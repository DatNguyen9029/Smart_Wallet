import { z } from "zod";
import {
  AiNotConfiguredError,
  runTextPipeline,
} from "@/lib/ai/orchestrator";
import {
  ProviderQuotaError,
  ProviderUpstreamError,
  SchemaValidationError,
} from "@/lib/ai/types";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const parseTextSchema = z.object({
  text: z.string().trim().min(2).max(300),
  request_id: z.string().uuid(),
  captured_at: z.string().optional(),
});

export async function POST(request: Request) {
  const [auth, bodyOutcome] = await Promise.all([
    getServerUserOnlyContext(),
    request
      .json()
      .then((b) => ({ ok: true as const, body: b }))
      .catch(() => ({ ok: false as const, body: null })),
  ]);

  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }
  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập trước khi trích xuất giao dịch.",
      retryable: false,
    });
  }

  if (!bodyOutcome.ok) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Nội dung yêu cầu không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = parseTextSchema.safeParse(bodyOutcome.body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Vui lòng nhập câu mô tả từ 2–300 ký tự.",
      retryable: false,
    });
  }

  const rl = checkRateLimit(`text:${auth.userId}`, {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return createErrorResponse({
      code: "RATE_LIMITED",
      message: "Bạn đang gửi yêu cầu hơi nhanh. Vui lòng đợi vài giây rồi thử lại.",
      retryable: true,
      requestId: parsed.data.request_id,
      headers: { "Retry-After": String(rl.retryAfterSeconds) },
    });
  }

  const capturedAt =
    parsed.data.captured_at && !Number.isNaN(Date.parse(parsed.data.captured_at))
      ? new Date(parsed.data.captured_at).toISOString()
      : new Date().toISOString();

  const supabase = auth.supabase;
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
      requestId: parsed.data.request_id,
    });
  }

  try {
    const result = await runTextPipeline({
      supabase,
      userId: auth.userId,
      requestId: parsed.data.request_id,
      capturedAt,
      text: parsed.data.text,
    });

    return createSuccessResponse(result);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return createErrorResponse({
        code: "SERVICE_NOT_CONFIGURED",
        message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
        retryable: false,
        requestId: parsed.data.request_id,
      });
    }
    if (error instanceof ProviderQuotaError) {
      return createErrorResponse({
        code: "PROVIDER_QUOTA_EXCEEDED",
        message:
          "Hệ thống AI tạm hết hạn mức miễn phí hôm nay. Bạn vẫn có thể nhập tay giao dịch.",
        retryable: false,
        requestId: parsed.data.request_id,
      });
    }
    if (error instanceof SchemaValidationError) {
      return createErrorResponse({
        code: "SCHEMA_VALIDATION_FAILED",
        message:
          "AI chưa trích xuất được giao dịch. Vui lòng thử lại hoặc nhập tay.",
        retryable: true,
        requestId: parsed.data.request_id,
      });
    }
    if (error instanceof ProviderUpstreamError) {
      return createErrorResponse({
        code: error.code,
        message: "AI chưa xử lý được yêu cầu. Vui lòng thử lại hoặc nhập tay.",
        retryable: true,
        requestId: parsed.data.request_id,
      });
    }

    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Có lỗi khi trích xuất giao dịch. Vui lòng thử lại.",
      retryable: true,
      requestId: parsed.data.request_id,
    });
  }
}

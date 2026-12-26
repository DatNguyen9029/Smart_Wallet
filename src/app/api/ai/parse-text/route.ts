import { z } from "zod";
import { AiNotConfiguredError, runTextPipeline } from "@/lib/ai/orchestrator";
import {
  ProviderQuotaError,
  ProviderUpstreamError,
  SchemaValidationError,
} from "@/lib/ai/types";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const parseTextSchema = z.object({
  text: z.string().trim().min(2).max(300),
  request_id: z.string().uuid(),
  captured_at: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await getServerAuthContext();
  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình biến môi trường Supabase.",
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Nội dung yêu cầu không phải JSON hợp lệ.",
      retryable: false,
    });
  }

  const parsed = parseTextSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message:
        "Vui lòng nhập câu mô tả từ 2–300 ký tự kèm request_id (UUID) hợp lệ.",
      retryable: false,
    });
  }

  const capturedAt =
    parsed.data.captured_at && !Number.isNaN(Date.parse(parsed.data.captured_at))
      ? new Date(parsed.data.captured_at).toISOString()
      : new Date().toISOString();

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình Supabase client.",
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
        message: error.message,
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
        message: error.message,
        retryable: true,
        requestId: parsed.data.request_id,
      });
    }
    if (error instanceof ProviderUpstreamError) {
      return createErrorResponse({
        code: error.code,
        message: error.message,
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

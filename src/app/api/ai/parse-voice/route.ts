import { z } from "zod";
import {
  AiNotConfiguredError,
  EmptyTranscriptError,
  runVoicePipeline,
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
import {
  MAX_AUDIO_BYTES,
  validateAudioUpload,
} from "@/lib/rules/audio-validator";
import * as supabaseServer from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const uuidSchema = z.string().uuid();

export async function POST(request: Request) {
  // Song song hóa kiểm tra JWT nhẹ (getServerUserOnlyContext, không gọi RPC is_admin) và đọc multipart FormData
  const hasFastUserCtx = "getServerUserOnlyContext" in supabaseServer;
  const userCtxPromise = hasFastUserCtx
    ? supabaseServer.getServerUserOnlyContext()
      : Promise.all([
          supabaseServer.getServerAuthContext({ skipAdminCheck: true }),
          supabaseServer.createServerSupabaseClient(),
        ]).then(([a, sb]) => ({
          configured: a.configured,
          authenticated: a.authenticated,
          userId: a.userId,
          email: a.email,
          supabase: sb,
        }));

  const [auth, formDataOutcome] = await Promise.all([
    userCtxPromise,
    request
      .formData()
      .then((fd) => ({ ok: true as const, formData: fd }))
      .catch(() => ({ ok: false as const, formData: null })),
  ]);
  const supabase = auth.supabase;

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
      message: "Vui lòng đăng nhập trước khi sử dụng tính năng ghi âm AI.",
      retryable: false,
    });
  }

  const rl = checkRateLimit(`voice:${auth.userId}`, {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return createErrorResponse({
      code: "RATE_LIMITED",
      message: "Bạn đang gửi yêu cầu hơi nhanh. Vui lòng đợi vài giây rồi thử lại.",
      retryable: true,
      headers: { "Retry-After": String(rl.retryAfterSeconds) },
    });
  }

  if (!formDataOutcome.ok || !formDataOutcome.formData) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }
  const formData = formDataOutcome.formData;

  const rawRequestId = formData.get("request_id");
  const requestIdParsed = uuidSchema.safeParse(
    typeof rawRequestId === "string" ? rawRequestId : ""
  );
  const requestId = requestIdParsed.success
    ? requestIdParsed.data
    : crypto.randomUUID();

  if (!requestIdParsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã yêu cầu không hợp lệ. Vui lòng thử lại.",
      retryable: false,
      requestId,
    });
  }

  const audioField = formData.get("audio");
  if (!(audioField instanceof File)) {
    return createErrorResponse({
      code: "AUDIO_EMPTY",
      message: "Không tìm thấy bản ghi âm. Vui lòng ghi âm lại.",
      retryable: false,
      requestId,
    });
  }

  const rawDuration = formData.get("client_duration_ms");
  const parsedDuration =
    typeof rawDuration === "string" && rawDuration.trim().length > 0
      ? Number(rawDuration)
      : null;

  if (audioField.size === 0) {
    return createErrorResponse({
      code: "AUDIO_EMPTY",
      message: "File ghi âm rỗng. Vui lòng ghi âm lại hoặc nhập câu chữ.",
      retryable: false,
      requestId,
    });
  }
  if (audioField.size > MAX_AUDIO_BYTES) {
    return createErrorResponse({
      code: "AUDIO_TOO_LARGE",
      message:
        "File ghi âm vượt quá giới hạn 2 MB. Vui lòng nói ngắn gọn 3–7 giây hoặc nhập câu chữ.",
      retryable: false,
      requestId,
    });
  }

  const arrayBuffer = await audioField.arrayBuffer();
  const audioBytes = new Uint8Array(arrayBuffer);

  const validation = validateAudioUpload({
    bytes: audioBytes,
    clientDurationMs:
      parsedDuration !== null && Number.isFinite(parsedDuration)
        ? parsedDuration
        : null,
  });

  if (!validation.ok) {
    return createErrorResponse({
      code: validation.code,
      message: validation.message,
      retryable: false,
      requestId,
    });
  }

  const rawCapturedAt = formData.get("captured_at");
  const capturedAt =
    typeof rawCapturedAt === "string" && !Number.isNaN(Date.parse(rawCapturedAt))
      ? new Date(rawCapturedAt).toISOString()
      : new Date().toISOString();

  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
      requestId,
    });
  }

  try {
    const result = await runVoicePipeline({
      supabase,
      userId: auth.userId,
      requestId,
      capturedAt,
      audioBytes,
      mimeType: validation.mimeType,
    });

    return createSuccessResponse(result);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return createErrorResponse({
        code: "SERVICE_NOT_CONFIGURED",
        message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
        retryable: false,
        requestId,
      });
    }
    if (error instanceof ProviderQuotaError) {
      return createErrorResponse({
        code: "PROVIDER_QUOTA_EXCEEDED",
        message:
          "Hệ thống AI tạm hết hạn mức miễn phí hôm nay. Bạn có thể chuyển sang nhập câu chữ hoặc nhập tay giao dịch.",
        retryable: false,
        requestId,
      });
    }
    if (error instanceof EmptyTranscriptError) {
      return createErrorResponse({
        code: "STT_EMPTY_TRANSCRIPT",
        message: error.message,
        retryable: false,
        requestId,
      });
    }
    if (error instanceof SchemaValidationError) {
      return createErrorResponse({
        code: "SCHEMA_VALIDATION_FAILED",
        message:
          "AI chưa trích xuất được giao dịch. Vui lòng thử lại hoặc nhập tay.",
        retryable: true,
        requestId,
      });
    }
    if (error instanceof ProviderUpstreamError) {
      return createErrorResponse({
        code: error.code,
        message:
          error.code === "STT_PROVIDER_ERROR"
            ? "Không nhận dạng được bản ghi âm. Vui lòng thử lại hoặc nhập câu chữ."
            : "AI chưa xử lý được yêu cầu. Vui lòng thử lại hoặc nhập tay.",
        retryable: true,
        requestId,
      });
    }

    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Có lỗi khi xử lý ghi âm. Vui lòng thử lại hoặc nhập câu chữ.",
      retryable: true,
      requestId,
    });
  }
}

import { CloudflareSTTProvider } from "@/lib/ai/cloudflare-stt";
import { ProviderQuotaError, ProviderUpstreamError } from "@/lib/ai/types";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { getCloudflareEnv } from "@/lib/env";
import { validateAudioUpload } from "@/lib/rules/audio-validator";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Endpoint xem trước phụ đề giọng nói trực tiếp (fallback khi trình duyệt không hỗ trợ Web Speech API).
 * - Kiểm tra phiên JWT & audio magic bytes/<=2MB (INV-05, INV-09).
 * - TUYỆT ĐỐI KHÔNG ghi `ai_logs` để bảo toàn số liệu đánh giá luận văn (INV-07, INV-10).
 * - TUYỆT ĐỐI KHÔNG console.log audio hay transcript (INV-07).
 */
export async function POST(request: Request) {
  const [auth, formDataOutcome] = await Promise.all([
    getServerUserOnlyContext(),
    request
      .formData()
      .then((fd) => ({ ok: true as const, formData: fd }))
      .catch(() => ({ ok: false as const, formData: null })),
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
      message: "Vui lòng đăng nhập để sử dụng xem trước giọng nói.",
      retryable: false,
    });
  }

  const cf = getCloudflareEnv();
  if (!cf) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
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

  const audioField = formData.get("audio");
  if (!(audioField instanceof File)) {
    return createErrorResponse({
      code: "AUDIO_EMPTY",
      message: "Không tìm thấy bản ghi âm để xem trước.",
      retryable: false,
    });
  }

  const arrayBuffer = await audioField.arrayBuffer();
  const audioBytes = new Uint8Array(arrayBuffer);

  const validation = validateAudioUpload({
    bytes: audioBytes,
    clientDurationMs: null,
  });

  if (!validation.ok) {
    return createErrorResponse({
      code: validation.code,
      message: validation.message,
      retryable: false,
    });
  }

  const stt = new CloudflareSTTProvider({
    accountId: cf.accountId,
    apiToken: cf.apiToken,
    modelId: cf.sttModel,
  });

  try {
    const result = await stt.transcribe({
      audioBytes,
      mimeType: validation.mimeType,
      language: "vi",
      requestId: crypto.randomUUID(),
    });
    return createSuccessResponse({
      transcript: result.transcript,
      latencyMs: result.latencyMs,
    });
  } catch (error) {
    if (error instanceof ProviderQuotaError) {
      return createErrorResponse({
        code: "PROVIDER_QUOTA_EXCEEDED",
        message: "Hệ thống AI tạm hết hạn mức miễn phí hôm nay.",
        retryable: false,
      });
    }
    if (error instanceof ProviderUpstreamError) {
      return createErrorResponse({
        code: error.code,
        message:
          "Không nhận dạng được bản ghi âm. Vui lòng thử lại hoặc nhập câu chữ.",
        retryable: true,
      });
    }
    return createErrorResponse({
      code: "STT_PROVIDER_ERROR",
      message: "Không thể nhận dạng đoạn ghi âm này.",
      retryable: true,
    });
  }
}

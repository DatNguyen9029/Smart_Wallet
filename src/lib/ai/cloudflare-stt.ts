import {
  AI_PROVIDER_NAME,
  LOCKED_STT_MODEL,
  ProviderQuotaError,
  ProviderUpstreamError,
  isCloudflareQuotaResponse,
  type STTInput,
  type STTProvider,
  type STTResult,
} from "./types";

const STT_TIMEOUT_MS = 18_000;

/**
 * Ngữ cảnh ngắn gọn (~110 token, dưới giới hạn 224 token của Whisper)
 * giúp nhận dạng chính xác từ vựng chi tiêu, khẩu ngữ ("quất", "cành", "xị") và số tiền tiếng Việt.
 */
export const VIETNAMESE_FINANCE_STT_PROMPT =
  "Sáng nay ăn phở bò bốn lăm ngàn, qua ăn cơm sườn hết hai mươi nghìn, bữa ni ăn bún bò, mì quảng, hủ tiếu ba chục bạc. Hôm qua đổ xăng Petrolimex năm mươi ngàn, gửi xe năm ca, đi Grab, mua đồ Shopee. Hôm tê đóng tiền điện, tiền nước, tiền trọ ba củ rưỡi. Tuần rồi nhận lương, hai xị, bốn lít, sáu lăm cành, một triệu rưỡi.";

export interface CloudflareSTTConfig {
  accountId: string;
  apiToken: string;
  modelId?: string | null;
}

export class CloudflareSTTProvider implements STTProvider {
  readonly name = AI_PROVIDER_NAME;
  private readonly accountId: string;
  private readonly apiToken: string;
  private readonly modelId: string;

  constructor(config: CloudflareSTTConfig) {
    this.accountId = config.accountId;
    this.apiToken = config.apiToken;
    this.modelId = config.modelId?.trim() || LOCKED_STT_MODEL;
  }

  async transcribe(input: STTInput): Promise<STTResult> {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/ai/run/${this.modelId}`;
    const audioBase64 = Buffer.from(input.audioBytes).toString("base64");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), STT_TIMEOUT_MS);
    const start = Date.now();

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio: audioBase64,
          task: "transcribe",
          language: input.language,
          vad_filter: true,
          initial_prompt: VIETNAMESE_FINANCE_STT_PROMPT,
        }),
        signal: controller.signal,
      });

      const latencyMs = Date.now() - start;
      const body = await response.json().catch(() => null);

      if (isCloudflareQuotaResponse(response.status, body)) {
        throw new ProviderQuotaError();
      }

      if (
        !response.ok ||
        !body ||
        typeof body !== "object" ||
        !("success" in body) ||
        !(body as { success: boolean }).success
      ) {
        throw new ProviderUpstreamError(
          "Dịch vụ nhận dạng giọng nói không xử lý được audio này.",
          "STT_PROVIDER_ERROR"
        );
      }

      const resultText =
        (body as { result?: { text?: unknown } }).result?.text ?? "";
      const transcript =
        typeof resultText === "string" ? resultText.trim() : "";

      return {
        transcript,
        provider: this.name,
        modelId: this.modelId,
        latencyMs,
      };
    } catch (error) {
      if (
        error instanceof ProviderQuotaError ||
        error instanceof ProviderUpstreamError
      ) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        throw new ProviderUpstreamError(
          "Nhận dạng giọng nói quá thời gian chờ. Vui lòng thử lại hoặc nhập câu chữ.",
          "STT_PROVIDER_ERROR"
        );
      }
      throw new ProviderUpstreamError(
        "Không thể kết nối đến dịch vụ nhận dạng giọng nói.",
        "STT_PROVIDER_ERROR"
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

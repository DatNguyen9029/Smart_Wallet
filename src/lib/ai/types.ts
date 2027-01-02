import type { RawLLMExtraction } from "@/lib/rules/pipeline-rules";
import type { WhitelistCategory } from "@/lib/rules/category-mapper";

export const PROMPT_VERSION = "v1.1";
export const SCHEMA_VERSION = "v1.1";
export const LOCKED_STT_MODEL = "@cf/openai/whisper-large-v3-turbo";
export const LOCKED_LLM_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const AI_PROVIDER_NAME = "cloudflare-workers-ai";

export interface STTInput {
  audioBytes: Uint8Array;
  mimeType: string;
  language: "vi";
  requestId: string;
}

export interface STTResult {
  transcript: string;
  provider: string;
  modelId: string;
  latencyMs: number;
}

export interface STTProvider {
  readonly name: string;
  transcribe(input: STTInput): Promise<STTResult>;
}

export interface ExtractionInput {
  transcript: string;
  allowedCategories: WhitelistCategory[];
  promptVersion: string;
  schemaVersion: string;
  requestId: string;
}

export interface ExtractionResult {
  raw: RawLLMExtraction;
  provider: string;
  modelId: string;
  latencyMs: number;
  retryCount: number;
  usageTokens?: { input?: number; output?: number };
}

export interface ExtractionProvider {
  readonly name: string;
  extract(input: ExtractionInput): Promise<ExtractionResult>;
}

export class ProviderQuotaError extends Error {
  readonly code = "PROVIDER_QUOTA_EXCEEDED" as const;
  constructor(message = "Hệ thống AI tạm hết hạn mức miễn phí hôm nay.") {
    super(message);
    this.name = "ProviderQuotaError";
  }
}

export class ProviderUpstreamError extends Error {
  readonly code: "STT_PROVIDER_ERROR" | "INTERNAL_ERROR";
  constructor(
    message: string,
    code: "STT_PROVIDER_ERROR" | "INTERNAL_ERROR" = "STT_PROVIDER_ERROR"
  ) {
    super(message);
    this.name = "ProviderUpstreamError";
    this.code = code;
  }
}

export class SchemaValidationError extends Error {
  readonly code = "SCHEMA_VALIDATION_FAILED" as const;
  readonly retryCount: number;
  constructor(message: string, retryCount: number) {
    super(message);
    this.name = "SchemaValidationError";
    this.retryCount = retryCount;
  }
}

/**
 * Phát hiện phản hồi hết hạn mức 10.000 Neurons/ngày của Cloudflare Workers AI (HTTP 429 / mã 3036).
 */
export function isCloudflareQuotaResponse(
  status: number,
  body: unknown
): boolean {
  if (status === 429) {
    return true;
  }
  const errors =
    body &&
    typeof body === "object" &&
    "errors" in body &&
    Array.isArray((body as { errors: unknown }).errors)
      ? (body as { errors: Array<{ code?: unknown; message?: unknown }> }).errors
      : [];

  return errors.some((err) => {
    const msg = String(err?.message ?? "").toLowerCase();
    return (
      err?.code === 3036 ||
      err?.code === 4006 ||
      msg.includes("quota") ||
      msg.includes("daily free allocation") ||
      msg.includes("neurons")
    );
  });
}

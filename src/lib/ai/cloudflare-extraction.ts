import { rawLLMExtractionSchema } from "@/lib/rules/pipeline-rules";
import {
  EXTRACTION_FEW_SHOT_MESSAGES,
  EXTRACTION_JSON_SCHEMA,
  EXTRACTION_MAX_OUTPUT_TOKENS,
  buildRetryPrompt,
  buildSystemPrompt,
  buildUserPrompt,
} from "./prompts";
import {
  AI_PROVIDER_NAME,
  LOCKED_LLM_MODEL,
  ProviderQuotaError,
  ProviderUpstreamError,
  SchemaValidationError,
  isCloudflareQuotaResponse,
  type ExtractionInput,
  type ExtractionProvider,
  type ExtractionResult,
} from "./types";

const LLM_TIMEOUT_MS = 20_000;
const MAX_SCHEMA_RETRIES = 1;
const LLM_MAX_OUTPUT_TOKENS = EXTRACTION_MAX_OUTPUT_TOKENS;

export interface CloudflareExtractionConfig {
  accountId: string;
  apiToken: string;
  modelId?: string | null;
}

function parseJsonCandidate(rawResponse: unknown): unknown {
  if (rawResponse && typeof rawResponse === "object") {
    return rawResponse;
  }
  if (typeof rawResponse === "string") {
    const trimmed = rawResponse.trim();
    try {
      return JSON.parse(trimmed);
    } catch {
      const start = trimmed.indexOf("{");
      const end = trimmed.lastIndexOf("}");
      if (start !== -1 && end > start) {
        return JSON.parse(trimmed.slice(start, end + 1));
      }
    }
  }
  throw new Error("Không tìm thấy JSON hợp lệ trong phản hồi LLM.");
}

export class CloudflareExtractionProvider implements ExtractionProvider {
  readonly name = AI_PROVIDER_NAME;
  private readonly accountId: string;
  private readonly apiToken: string;
  private readonly modelId: string;

  constructor(config: CloudflareExtractionConfig) {
    this.accountId = config.accountId;
    this.apiToken = config.apiToken;
    this.modelId = config.modelId?.trim() || LOCKED_LLM_MODEL;
  }

  private async callModel(
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>
  ) {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/ai/run/${this.modelId}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          temperature: 0,
          max_tokens: LLM_MAX_OUTPUT_TOKENS,
          messages,
          response_format: {
            type: "json_schema",
            json_schema: EXTRACTION_JSON_SCHEMA,
          },
        }),
        signal: controller.signal,
      });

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
          "Dịch vụ trích xuất AI trả lỗi.",
          "INTERNAL_ERROR"
        );
      }

      const resultObj = (body as { result?: { response?: unknown; usage?: { prompt_tokens?: number; completion_tokens?: number } } }).result;
      return {
        rawResponse: resultObj?.response,
        usage: resultObj?.usage
          ? {
              input: resultObj.usage.prompt_tokens,
              output: resultObj.usage.completion_tokens,
            }
          : undefined,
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
          "Trích xuất thông tin quá thời gian chờ.",
          "INTERNAL_ERROR"
        );
      }
      throw new ProviderUpstreamError(
        "Không thể kết nối đến dịch vụ trích xuất AI.",
        "INTERNAL_ERROR"
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async extract(input: ExtractionInput): Promise<ExtractionResult> {
    const start = Date.now();
    const messages: Array<{
      role: "system" | "user" | "assistant";
      content: string;
    }> = [
      { role: "system", content: buildSystemPrompt(input.allowedCategories) },
      ...EXTRACTION_FEW_SHOT_MESSAGES,
      { role: "user", content: buildUserPrompt(input.transcript) },
    ];

    let lastErrorSummary = "Phản hồi JSON không đúng lược đồ.";
    let usageTokens: { input?: number; output?: number } | undefined;

    for (let attempt = 0; attempt <= MAX_SCHEMA_RETRIES; attempt += 1) {
      const { rawResponse, usage } = await this.callModel(messages);
      if (usage) {
        usageTokens = {
          input: (usageTokens?.input ?? 0) + (usage.input ?? 0),
          output: (usageTokens?.output ?? 0) + (usage.output ?? 0),
        };
      }

      try {
        const jsonObj = parseJsonCandidate(rawResponse);
        const validated = rawLLMExtractionSchema.safeParse(jsonObj);
        if (validated.success) {
          return {
            raw: validated.data,
            provider: this.name,
            modelId: this.modelId,
            latencyMs: Date.now() - start,
            retryCount: attempt,
            usageTokens,
          };
        }

        lastErrorSummary = validated.error.issues
          .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
          .join("; ");
      } catch (parseErr) {
        lastErrorSummary =
          parseErr instanceof Error ? parseErr.message : "JSON parse error";
      }

      if (attempt < MAX_SCHEMA_RETRIES) {
        messages.push({
          role: "assistant",
          content:
            typeof rawResponse === "string"
              ? rawResponse.slice(0, 600)
              : JSON.stringify(rawResponse ?? {}).slice(0, 600),
        });
        messages.push({
          role: "user",
          content: buildRetryPrompt(lastErrorSummary),
        });
      }
    }

    throw new SchemaValidationError(
      "Mô hình AI trả dữ liệu sai lược đồ sau 1 lần thử lại.",
      MAX_SCHEMA_RETRIES
    );
  }
}

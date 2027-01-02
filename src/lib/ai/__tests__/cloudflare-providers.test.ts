import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CloudflareExtractionProvider } from "@/lib/ai/cloudflare-extraction";
import { runTextPipeline, runVoicePipeline } from "@/lib/ai/orchestrator";
import {
  ProviderQuotaError,
  SchemaValidationError,
  isCloudflareQuotaResponse,
} from "@/lib/ai/types";
import { ERROR_HTTP_STATUS, createErrorResponse } from "@/lib/api/errors";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createMockSupabase(): {
  supabase: SupabaseClient;
  insertedLogs: Array<Record<string, unknown>>;
} {
  const insertedLogs: Array<Record<string, unknown>> = [];

  const mock = {
    from(table: string) {
      if (table === "categories") {
        return {
          select: async () => ({
            data: [{ id: "c-food", name: "Ăn uống", type: "expense" }],
            error: null,
          }),
        };
      }
      if (table === "category_mappings") {
        return {
          select: async () => ({
            data: [
              {
                id: "m1",
                match_type: "keyword",
                pattern: "phở",
                category_id: "c-food",
              },
            ],
            error: null,
          }),
        };
      }
      if (table === "ai_logs") {
        return {
          insert: async (payload: Record<string, unknown>) => {
            insertedLogs.push(payload);
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table in mock Supabase: ${table}`);
    },
  };

  return {
    supabase: mock as unknown as SupabaseClient,
    insertedLogs,
  };
}

describe("Cloudflare AI providers & orchestrator (retry + quota 429/3036)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("isCloudflareQuotaResponse phát hiện đúng HTTP 429 và mã 3036, bỏ qua lỗi 500 khác", () => {
    expect(isCloudflareQuotaResponse(429, null)).toBe(true);
    expect(
      isCloudflareQuotaResponse(400, {
        success: false,
        errors: [{ code: 3036, message: "Exceeded daily free allocation" }],
      })
    ).toBe(true);
    expect(
      isCloudflareQuotaResponse(500, {
        success: false,
        errors: [{ code: 9999, message: "Internal server failure" }],
      })
    ).toBe(false);
  });

  it("CloudflareExtractionProvider retry đúng 1 lần khi lần đầu sai lược đồ Zod và thành công ở lần sau", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: {
            response: {
              outcome: "extract",
              reason_code: "OK",
              amount_vnd: 45000,
            },
            usage: { prompt_tokens: 100, completion_tokens: 20 },
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: {
            response: {
              outcome: "extract",
              reason_code: "OK",
              transaction_type: "expense",
              amount_raw: "45k",
              amount_vnd: 45000,
              date_expression: "sáng nay",
              category_name: "Ăn uống",
              merchant: null,
              keyword: "phở",
              note: "Ăn phở sáng",
              clarification_question: null,
            },
            usage: { prompt_tokens: 130, completion_tokens: 45 },
          },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new CloudflareExtractionProvider({
      accountId: "test-cf-account",
      apiToken: "test-cf-token",
    });
    const result = await provider.extract({
      transcript: "Sáng nay ăn phở 45k",
      allowedCategories: [{ id: "c-food", name: "Ăn uống", type: "expense" }],
      promptVersion: "v1.1",
      schemaVersion: "v1.1",
      requestId: "550e8400-e29b-41d4-a716-446655440000",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.retryCount).toBe(1);
    expect(result.raw.amount_vnd).toBe(45000);
    expect(result.usageTokens).toEqual({ input: 230, output: 65 });

    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    expect(secondBody.messages.length).toBeGreaterThan(firstBody.messages.length);
  });

  it("runTextPipeline dừng sau 1 lần retry khi JSON/schema sai liên tiếp, trả 502 SCHEMA_VALIDATION_FAILED và ghi d_tech_error sạch transcript (INV-07)", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-cf-account");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-cf-token");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: { response: "not-a-json-payload" },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: { response: { outcome: "bad_enum", reason_code: "OK" } },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const { supabase, insertedLogs } = createMockSupabase();
    const requestId = "550e8400-e29b-41d4-a716-446655440001";

    let caughtError: unknown;
    try {
      await runTextPipeline({
        supabase,
        userId: "u-1",
        requestId,
        capturedAt: "2026-12-27T05:00:00.000Z",
        text: "Sáng nay ăn phở bí mật 45k",
      });
    } catch (error) {
      caughtError = error;
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(caughtError).toBeInstanceOf(SchemaValidationError);

    const schemaErr = caughtError as SchemaValidationError;
    expect(schemaErr.code).toBe("SCHEMA_VALIDATION_FAILED");
    expect(schemaErr.retryCount).toBe(1);
    expect(ERROR_HTTP_STATUS[schemaErr.code]).toBe(502);
    expect(
      createErrorResponse({
        code: schemaErr.code,
        message: schemaErr.message,
        retryable: true,
        requestId,
      }).status
    ).toBe(502);

    expect(insertedLogs).toHaveLength(1);
    expect(insertedLogs[0]).toMatchObject({
      pipeline_status: "failed",
      error_code: "SCHEMA_VALIDATION_FAILED",
      eval_group: "d_tech_error",
      usage_meta: { retry_count: 1 },
    });
    expect(JSON.stringify(insertedLogs[0])).not.toContain("phở bí mật");
  });

  it("runTextPipeline dừng ngay khi Cloudflare LLM trả HTTP 429, ném ProviderQuotaError (503) và ghi d_tech_error (D-12)", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-cf-account");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-cf-token");

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          errors: [{ code: 10000, message: "Rate limit exceeded" }],
        },
        429
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const { supabase, insertedLogs } = createMockSupabase();
    const requestId = "550e8400-e29b-41d4-a716-446655440002";

    let caughtError: unknown;
    try {
      await runTextPipeline({
        supabase,
        userId: "u-1",
        requestId,
        capturedAt: "2026-12-27T05:00:00.000Z",
        text: "Ăn sáng 30k",
      });
    } catch (error) {
      caughtError = error;
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(caughtError).toBeInstanceOf(ProviderQuotaError);
    expect((caughtError as ProviderQuotaError).code).toBe(
      "PROVIDER_QUOTA_EXCEEDED"
    );
    expect(
      createErrorResponse({
        code: "PROVIDER_QUOTA_EXCEEDED",
        message: "Hết hạn mức",
        retryable: false,
        requestId,
      }).status
    ).toBe(503);

    expect(insertedLogs).toHaveLength(1);
    expect(insertedLogs[0]).toMatchObject({
      pipeline_status: "failed",
      error_code: "PROVIDER_QUOTA_EXCEEDED",
      eval_group: "d_tech_error",
    });
  });

  it("runVoicePipeline dừng ngay khi Cloudflare STT trả mã 3036, không gọi LLM và ghi ai_logs sạch audio (INV-07, D-12)", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-cf-account");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-cf-token");

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          errors: [
            {
              code: 3036,
              message: "Exceeded daily free allocation of 10,000 neurons",
            },
          ],
        },
        400
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const { supabase, insertedLogs } = createMockSupabase();
    const requestId = "550e8400-e29b-41d4-a716-446655440003";
    const wavBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
    ]);

    let caughtError: unknown;
    try {
      await runVoicePipeline({
        supabase,
        userId: "u-1",
        requestId,
        capturedAt: "2026-12-27T05:00:00.000Z",
        audioBytes: wavBytes,
        mimeType: "audio/wav",
      });
    } catch (error) {
      caughtError = error;
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(caughtError).toBeInstanceOf(ProviderQuotaError);
    expect((caughtError as ProviderQuotaError).code).toBe(
      "PROVIDER_QUOTA_EXCEEDED"
    );

    expect(insertedLogs).toHaveLength(1);
    expect(insertedLogs[0]).toMatchObject({
      input_mode: "voice",
      pipeline_status: "failed",
      error_code: "PROVIDER_QUOTA_EXCEEDED",
      eval_group: "d_tech_error",
    });
    expect(JSON.stringify(insertedLogs[0])).not.toContain("UklGR");
  });

  it("runTextPipeline dừng ngay khi lần retry gặp mã 3036, không gọi lần 3 và ghi ai_logs sạch transcript", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-cf-account");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-cf-token");

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: { response: "not-a-json-payload" },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            success: false,
            errors: [
              {
                code: 3036,
                message: "Exceeded daily free allocation of 10,000 neurons",
              },
            ],
          },
          400
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const { supabase, insertedLogs } = createMockSupabase();
    const requestId = "550e8400-e29b-41d4-a716-446655440004";

    await expect(
      runTextPipeline({
        supabase,
        userId: "u-1",
        requestId,
        capturedAt: "2026-12-27T05:00:00.000Z",
        text: "Sáng nay ăn phở bí mật 45k",
      })
    ).rejects.toBeInstanceOf(ProviderQuotaError);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(insertedLogs).toHaveLength(1);
    expect(insertedLogs[0]).toMatchObject({
      input_mode: "text",
      pipeline_status: "failed",
      error_code: "PROVIDER_QUOTA_EXCEEDED",
      eval_group: "d_tech_error",
    });
    expect(JSON.stringify(insertedLogs[0])).not.toContain("bí mật");
  });

  it("runVoicePipeline giữ nguyên raw transcript cho WER/CER (INV-10), trả kèm suggestedTranscript/rawAlternative và không rò rỉ vào ai_logs (INV-07)", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-cf-account");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-cf-token");

    const rawNoisy = "Qua ăn cơm sượng hệt hai mưới nghìn";
    const restoredClean = "Qua ăn cơm sườn hết hai mươi nghìn";

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: { text: rawNoisy },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: {
            response: {
              outcome: "extract",
              reason_code: "OK",
              transaction_type: "expense",
              amount_raw: "hai mươi nghìn",
              amount_vnd: 20000,
              date_expression: "qua",
              category_name: "Ăn uống",
              merchant: null,
              keyword: "cơm sườn",
              note: "Ăn cơm sườn",
              clarification_question: null,
              suggested_transcript: restoredClean,
            },
          },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const { supabase, insertedLogs } = createMockSupabase();
    const res = await runVoicePipeline({
      supabase,
      userId: "u-1",
      requestId: "550e8400-e29b-41d4-a716-446655440099",
      capturedAt: "2026-12-27T05:00:00.000Z",
      audioBytes: new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]),
      mimeType: "audio/wav",
    });

    expect(res.transcript).toBe(rawNoisy);
    expect(res.suggestedTranscript).toBe(restoredClean);
    expect(res.rawAlternative).not.toBeNull();
    expect(res.draft.amountVnd).toBe(20000);
    expect(res.draft.transactionDate).toBe("2026-12-26");

    const llmCallBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
      max_tokens?: number;
      messages: Array<{ role: string }>;
    };
    expect(llmCallBody.max_tokens).toBe(220);

    expect(insertedLogs).toHaveLength(1);
    expect(insertedLogs[0]).toMatchObject({
      prompt_version: "v1.1",
      schema_version: "v1.1",
      usage_meta: {
        initial_category_source: "llm_suggestion",
        has_suggestion: true,
      },
    });
    const logDump = JSON.stringify(insertedLogs[0]);
    expect(logDump).not.toContain("cơm sượng");
    expect(logDump).not.toContain("cơm sườn");
  });
});

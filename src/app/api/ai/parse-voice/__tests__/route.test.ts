import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ai/parse-voice/route";
import { ProviderQuotaError } from "@/lib/ai/types";
import { resetRateLimitStore } from "@/lib/api/rate-limit";
import { MAX_AUDIO_BYTES } from "@/lib/rules/audio-validator";
import { buildWebm, webmBlocks } from "@/lib/rules/__tests__/webm-fixture";

const {
  runVoicePipelineMock,
  getServerAuthContextMock,
  createServerSupabaseClientMock,
} = vi.hoisted(() => ({
  runVoicePipelineMock: vi.fn(),
  getServerAuthContextMock: vi.fn(),
  createServerSupabaseClientMock: vi.fn(),
}));

vi.mock("@/lib/ai/orchestrator", () => {
  class AiNotConfiguredError extends Error {
    readonly code = "SERVICE_NOT_CONFIGURED" as const;
  }
  class EmptyTranscriptError extends Error {
    readonly code = "STT_EMPTY_TRANSCRIPT" as const;
  }
  return {
    AiNotConfiguredError,
    EmptyTranscriptError,
    runVoicePipeline: runVoicePipelineMock,
  };
});

vi.mock("@/lib/supabase/server", () => ({
  getServerAuthContext: getServerAuthContextMock,
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const REQUEST_ID = "550e8400-e29b-41d4-a716-446655440010";
const USER_ID = "user-route-test";
const CAPTURED_AT = "2026-12-28T03:00:00.000Z";

function buildMissingDurationWebm(blockCount: number): Uint8Array {
  // Mô phỏng MediaRecorder: Segment + Cluster kích thước vô hạn, không ghi Info/Duration.
  return buildWebm({
    unknownSizeSegment: true,
    clusters: [
      {
        timecode: 0,
        unknownSize: true,
        blocks: webmBlocks(blockCount),
      },
    ],
    trailingCues: true,
  });
}

function makeFormData(
  bytes: Uint8Array,
  clientDurationMs?: number
): FormData {
  // Sao chép sang ArrayBuffer chuẩn để File nhận BlobPart (TS 6 tách ArrayBufferLike).
  const audioBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(audioBuffer).set(bytes);
  const formData = new FormData();
  formData.append(
    "audio",
    new File([audioBuffer], "voice.webm", { type: "audio/webm" })
  );
  formData.append("request_id", REQUEST_ID);
  formData.append("captured_at", CAPTURED_AT);
  if (clientDurationMs !== undefined) {
    formData.append("client_duration_ms", String(clientDurationMs));
  }
  return formData;
}

function makeRequest(formData: FormData): Request {
  return new Request("http://localhost/api/ai/parse-voice", {
    method: "POST",
    body: formData,
  });
}

interface VoiceErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
    retryable: boolean;
    request_id: string;
  };
}

describe("POST /api/ai/parse-voice với WebM thiếu Duration", () => {
  beforeEach(() => {
    resetRateLimitStore();
    runVoicePipelineMock.mockReset();
    getServerAuthContextMock.mockReset();
    createServerSupabaseClientMock.mockReset();
    getServerAuthContextMock.mockResolvedValue({
      configured: true,
      authenticated: true,
      userId: USER_ID,
      email: null,
      isAdmin: false,
    });
    createServerSupabaseClientMock.mockResolvedValue({});
  });

  it("từ chối WebM ước lượng 80 ms dù client_duration_ms khai 3000 ms và không gọi AI", async () => {
    const shortWebm = buildMissingDurationWebm(4);

    const res = await POST(makeRequest(makeFormData(shortWebm, 3000)));
    const body = (await res.json()) as VoiceErrorBody;

    expect(res.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("AUDIO_DURATION_INVALID");
    expect(body.error.retryable).toBe(false);
    expect(body.error.request_id).toBe(REQUEST_ID);
    expect(body.error.message).toContain("0,8–10 giây");
    expect(runVoicePipelineMock).not.toHaveBeenCalled();
  });

  it("chấp nhận WebM ước lượng 3,5 s dù client_duration_ms khai 500 ms và chuyển audio/webm vào pipeline", async () => {
    const validWebm = buildMissingDurationWebm(175);
    const pipelineResult = {
      requestId: REQUEST_ID,
      inputMode: "voice",
      status: "ready_for_review",
      transcript: "Sáng nay ăn phở bốn lăm ngàn",
    };
    runVoicePipelineMock.mockResolvedValue(pipelineResult);

    const res = await POST(makeRequest(makeFormData(validWebm, 500)));
    const body = (await res.json()) as { ok: boolean; data: unknown };

    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data).toEqual(pipelineResult);
    expect(runVoicePipelineMock).toHaveBeenCalledTimes(1);

    const pipelineInput = runVoicePipelineMock.mock.calls[0]?.[0] as {
      userId: string;
      requestId: string;
      capturedAt: string;
      mimeType: string;
      audioBytes: Uint8Array;
    };
    expect(pipelineInput.userId).toBe(USER_ID);
    expect(pipelineInput.requestId).toBe(REQUEST_ID);
    expect(pipelineInput.capturedAt).toBe(CAPTURED_AT);
    expect(pipelineInput.mimeType).toBe("audio/webm");
    expect(Array.from(pipelineInput.audioBytes)).toEqual(
      Array.from(validWebm)
    );
  });

  it("trả 503 PROVIDER_QUOTA_EXCEEDED đúng contract khi pipeline hết hạn mức AI", async () => {
    const validWebm = buildMissingDurationWebm(175);
    runVoicePipelineMock.mockRejectedValue(new ProviderQuotaError());

    const res = await POST(makeRequest(makeFormData(validWebm, 3500)));
    const body = (await res.json()) as VoiceErrorBody;

    expect(res.status).toBe(503);
    expect(body).toEqual({
      ok: false,
      error: {
        code: "PROVIDER_QUOTA_EXCEEDED",
        message: expect.stringContaining("nhập câu chữ"),
        retryable: false,
        request_id: REQUEST_ID,
      },
    });
    expect(body.error.message).toContain("nhập tay");
    expect(JSON.stringify(body)).not.toContain("ProviderQuotaError");
  });

  it("từ chối file vượt 2 MB ngay trước khi gọi AI", async () => {
    const oversized = new Uint8Array(MAX_AUDIO_BYTES + 1);
    const res = await POST(makeRequest(makeFormData(oversized, 3000)));
    const body = (await res.json()) as VoiceErrorBody;

    expect(res.status).toBe(413);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("AUDIO_TOO_LARGE");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(runVoicePipelineMock).not.toHaveBeenCalled();
  });

  it("trả 429 RATE_LIMITED kèm Retry-After khi vượt 15 yêu cầu/phút", async () => {
    const validWebm = buildMissingDurationWebm(175);
    runVoicePipelineMock.mockResolvedValue({
      requestId: REQUEST_ID,
      inputMode: "voice",
      status: "ready_for_review",
      transcript: "test",
    });

    for (let i = 0; i < 15; i += 1) {
      const res = await POST(makeRequest(makeFormData(validWebm, 3500)));
      expect(res.status).toBe(200);
    }

    const limitedRes = await POST(makeRequest(makeFormData(validWebm, 3500)));
    const limitedBody = (await limitedRes.json()) as VoiceErrorBody;

    expect(limitedRes.status).toBe(429);
    expect(limitedBody.error.code).toBe("RATE_LIMITED");
    expect(Number(limitedRes.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(runVoicePipelineMock).toHaveBeenCalledTimes(15);
  });
});

describe("runVoicePipeline telemetry sạch PII (INV-07)", () => {
  it("ghi audio_mime và audio_bytes vào usage_meta, tải catalog song song STT và không ghi transcript/audio", async () => {
    const prevAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
    const prevToken = process.env.CLOUDFLARE_API_TOKEN;
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf-test-account";
    process.env.CLOUDFLARE_API_TOKEN = "cf-test-token";

    const insertedLogs: Record<string, unknown>[] = [];
    const tableCalls: string[] = [];
    const supabaseStub = {
      from(table: string) {
        tableCalls.push(table);
        if (table === "categories") {
          return {
            select: async () => ({
              data: [{ id: "cat-1", name: "Ăn uống", type: "expense" }],
              error: null,
            }),
          };
        }
        if (table === "category_mappings") {
          return {
            select: async () => ({
              data: [],
              error: null,
            }),
          };
        }
        if (table === "ai_logs") {
          return {
            insert: async (row: Record<string, unknown>) => {
              insertedLogs.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const transcriptText = "Sáng nay ăn phở bốn lăm ngàn";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const target = String(url);
      if (target.includes("whisper")) {
        return new Response(
          JSON.stringify({ success: true, result: { text: transcriptText } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            response: {
              outcome: "extract",
              reason_code: "OK",
              transaction_type: "expense",
              amount_raw: "bốn lăm ngàn",
              amount_vnd: 45000,
              date_expression: "sáng nay",
              category_name: "Ăn uống",
              merchant: null,
              keyword: "phở",
              note: "Ăn phở",
              clarification_question: null,
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    try {
      const realOrchestrator = await vi.importActual<
        typeof import("@/lib/ai/orchestrator")
      >("@/lib/ai/orchestrator");

      const sampleAudio = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);
      const result = await realOrchestrator.runVoicePipeline({
        supabase: supabaseStub as never,
        userId: USER_ID,
        requestId: REQUEST_ID,
        capturedAt: CAPTURED_AT,
        audioBytes: sampleAudio,
        mimeType: "audio/wav",
      });

      expect(result.status).toBe("ready_for_review");
      expect(tableCalls).toContain("categories");
      expect(tableCalls).toContain("category_mappings");
      expect(insertedLogs).toHaveLength(1);
      const logRow = insertedLogs[0];
      expect(logRow.usage_meta).toEqual({
        audio_mime: "audio/wav",
        audio_bytes: sampleAudio.byteLength,
        retry_count: 0,
        tokens: null,
        initial_category_source: "llm_suggestion",
        has_suggestion: false,
      });
      const serializedLog = JSON.stringify(logRow);
      expect(serializedLog).not.toContain(transcriptText);
      expect(serializedLog).not.toContain("RIFF");
      expect(serializedLog).not.toContain("signed_url");
    } finally {
      fetchSpy.mockRestore();
      if (prevAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
      else process.env.CLOUDFLARE_ACCOUNT_ID = prevAccount;
      if (prevToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
      else process.env.CLOUDFLARE_API_TOKEN = prevToken;
    }
  });
});

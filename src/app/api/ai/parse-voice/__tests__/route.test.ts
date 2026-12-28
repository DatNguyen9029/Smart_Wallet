import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ai/parse-voice/route";
import { ProviderQuotaError } from "@/lib/ai/types";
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
});

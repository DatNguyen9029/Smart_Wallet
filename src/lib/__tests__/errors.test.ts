import { describe, expect, it } from "vitest";
import {
  ERROR_HTTP_STATUS,
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";

describe("api/errors", () => {
  it("ánh xạ đúng HTTP status theo SPEC.md mục 7.3", () => {
    expect(ERROR_HTTP_STATUS.UNAUTHORIZED).toBe(401);
    expect(ERROR_HTTP_STATUS.FORBIDDEN).toBe(403);
    expect(ERROR_HTTP_STATUS.AUDIO_EMPTY).toBe(400);
    expect(ERROR_HTTP_STATUS.INVALID_AUDIO_MIME).toBe(400);
    expect(ERROR_HTTP_STATUS.AUDIO_TOO_LARGE).toBe(413);
    expect(ERROR_HTTP_STATUS.STT_EMPTY_TRANSCRIPT).toBe(422);
    expect(ERROR_HTTP_STATUS.SCHEMA_VALIDATION_FAILED).toBe(502);
    expect(ERROR_HTTP_STATUS.PROVIDER_QUOTA_EXCEEDED).toBe(503);
    expect(ERROR_HTTP_STATUS.RATE_LIMITED).toBe(429);
  });

  it("trả đúng JSON contract lỗi và không lộ stack trace", async () => {
    const reqId = "550e8400-e29b-41d4-a716-446655440000";
    const res = createErrorResponse({
      code: "PROVIDER_QUOTA_EXCEEDED",
      message: "Hết hạn mức miễn phí hôm nay.",
      retryable: false,
      requestId: reqId,
    });

    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body).toEqual({
      ok: false,
      error: {
        code: "PROVIDER_QUOTA_EXCEEDED",
        message: "Hết hạn mức miễn phí hôm nay.",
        retryable: false,
        request_id: reqId,
      },
    });
  });

  it("chuyển tiếp header Retry-After khi trả RATE_LIMITED", async () => {
    const res = createErrorResponse({
      code: "RATE_LIMITED",
      message: "Quá nhiều yêu cầu.",
      headers: { "Retry-After": "42" },
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Retry-After")).toBe("42");
  });

  it("trả đúng JSON contract thành công kèm Cache-Control: no-store", async () => {
    const res = createSuccessResponse({ ping: "ok" }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, data: { ping: "ok" } });
  });
});

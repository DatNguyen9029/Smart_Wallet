import { NextResponse } from "next/server";

/**
 * Bảng mã lỗi chuẩn hóa theo SPEC.md mục 7.3.
 * Mọi API response lỗi đều đi qua createErrorResponse (fail-closed, không lộ stack trace).
 */
export type AppErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "AUDIO_EMPTY"
  | "INVALID_AUDIO_MIME"
  | "AUDIO_TOO_LARGE"
  | "AUDIO_DURATION_INVALID"
  | "STT_EMPTY_TRANSCRIPT"
  | "STT_PROVIDER_ERROR"
  | "SCHEMA_VALIDATION_FAILED"
  | "PROVIDER_QUOTA_EXCEEDED"
  | "FUTURE_DATE_BLOCKED"
  | "INVALID_CATEGORY"
  | "RATE_LIMITED"
  | "SERVICE_NOT_CONFIGURED"
  | "INTERNAL_ERROR";

export const ERROR_HTTP_STATUS: Record<AppErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  AUDIO_EMPTY: 400,
  INVALID_AUDIO_MIME: 400,
  AUDIO_TOO_LARGE: 413,
  AUDIO_DURATION_INVALID: 400,
  STT_EMPTY_TRANSCRIPT: 422,
  STT_PROVIDER_ERROR: 502,
  SCHEMA_VALIDATION_FAILED: 502,
  PROVIDER_QUOTA_EXCEEDED: 503,
  FUTURE_DATE_BLOCKED: 400,
  INVALID_CATEGORY: 400,
  RATE_LIMITED: 429,
  SERVICE_NOT_CONFIGURED: 503,
  INTERNAL_ERROR: 500,
};

export interface ErrorResponsePayload {
  ok: false;
  error: {
    code: AppErrorCode;
    message: string;
    retryable: boolean;
    request_id: string;
  };
}

export interface SuccessResponsePayload<T> {
  ok: true;
  data: T;
}

export interface CreateErrorOptions {
  code: AppErrorCode;
  message: string;
  retryable?: boolean;
  requestId?: string;
  status?: number;
  headers?: HeadersInit;
}

function buildApiHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  headers.set("Cache-Control", "no-store");
  return headers;
}

export function createErrorResponse(
  options: CreateErrorOptions
): NextResponse<ErrorResponsePayload> {
  const status = options.status ?? ERROR_HTTP_STATUS[options.code];
  const requestId = options.requestId ?? crypto.randomUUID();
  const retryable =
    options.retryable ??
    (options.code === "RATE_LIMITED" || options.code === "STT_PROVIDER_ERROR");

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: options.code,
        message: options.message,
        retryable,
        request_id: requestId,
      },
    },
    { status, headers: buildApiHeaders(options.headers) }
  );
}

export function createSuccessResponse<T>(
  data: T,
  status = 200
): NextResponse<SuccessResponsePayload<T>> {
  return NextResponse.json(
    { ok: true, data },
    { status, headers: buildApiHeaders() }
  );
}

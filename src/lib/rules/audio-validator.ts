/**
 * Kiểm tra audio phía server bằng magic bytes (file signature), kích thước và thời lượng (INV-09).
 * Không tin mù quáng Content-Type hay phần mở rộng file do client gửi.
 * Với các container đọc được metadata (WAV, MP4/M4A, OGG, WebM có Duration hoặc quét
 * Cluster để ước lượng), thời lượng được đọc trực tiếp từ file thay vì tin `clientDurationMs`
 * do frontend gửi (AGENTS.md §6.3).
 */

import {
  parseMp4DurationMs,
  parseOggDurationMs,
  parseWavDurationMs,
  parseWebmDurationMs,
} from "./audio-duration";

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB (dưới giới hạn 4.5 MB Vercel Functions)
export const MIN_AUDIO_DURATION_MS = 800; // 0.8s
export const MAX_AUDIO_DURATION_MS = 10_000; // 10s (mục tiêu 3–7s)

export type VerifiedAudioMime =
  | "audio/webm"
  | "audio/mp4"
  | "audio/ogg"
  | "audio/wav";

export type AudioDurationSource =
  | "server_wav"
  | "server_mp4"
  | "server_ogg"
  | "server_webm"
  | "client"
  | "none";

export type AudioValidationErrorCode =
  | "AUDIO_EMPTY"
  | "AUDIO_TOO_LARGE"
  | "INVALID_AUDIO_MIME"
  | "AUDIO_DURATION_INVALID";

export type AudioValidationResult =
  | {
      ok: true;
      mimeType: VerifiedAudioMime;
      sizeBytes: number;
      durationMs: number | null;
      durationSource: AudioDurationSource;
    }
  | {
      ok: false;
      code: AudioValidationErrorCode;
      message: string;
    };

function matchesBytes(
  bytes: Uint8Array,
  offset: number,
  expected: number[]
): boolean {
  if (bytes.length < offset + expected.length) {
    return false;
  }
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[offset + i] !== expected[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Nhận diện MIME audio thực tế từ magic bytes / container signature.
 */
export function detectAudioMimeFromMagicBytes(
  bytes: Uint8Array
): VerifiedAudioMime | null {
  if (bytes.length < 12) {
    return null;
  }

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (matchesBytes(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    return "audio/webm";
  }

  // MP4 / M4A container: 'ftyp' at byte offset 4
  if (matchesBytes(bytes, 4, [0x66, 0x74, 0x79, 0x70])) {
    return "audio/mp4";
  }

  // OGG container: 'OggS' at offset 0
  if (matchesBytes(bytes, 0, [0x4f, 0x67, 0x67, 0x53])) {
    return "audio/ogg";
  }

  // WAV container: 'RIFF' at 0 and 'WAVE' at 8
  if (
    matchesBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    matchesBytes(bytes, 8, [0x57, 0x41, 0x56, 0x45])
  ) {
    return "audio/wav";
  }

  return null;
}

function readServerDuration(
  bytes: Uint8Array,
  mimeType: VerifiedAudioMime
): { durationMs: number; source: AudioDurationSource } | null {
  let durationMs: number | null = null;
  let source: AudioDurationSource = "none";

  switch (mimeType) {
    case "audio/wav":
      durationMs = parseWavDurationMs(bytes);
      source = "server_wav";
      break;
    case "audio/mp4":
      durationMs = parseMp4DurationMs(bytes);
      source = "server_mp4";
      break;
    case "audio/ogg":
      durationMs = parseOggDurationMs(bytes);
      source = "server_ogg";
      break;
    case "audio/webm":
      durationMs = parseWebmDurationMs(bytes);
      source = "server_webm";
      break;
  }

  return durationMs !== null ? { durationMs, source } : null;
}

export interface ValidateAudioUploadInput {
  bytes: Uint8Array;
  clientDurationMs?: number | null;
}

export function validateAudioUpload(
  input: ValidateAudioUploadInput
): AudioValidationResult {
  const { bytes, clientDurationMs } = input;

  if (bytes.length === 0) {
    return {
      ok: false,
      code: "AUDIO_EMPTY",
      message: "File ghi âm rỗng. Vui lòng ghi âm lại hoặc nhập câu chữ.",
    };
  }

  if (bytes.length > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      code: "AUDIO_TOO_LARGE",
      message:
        "File ghi âm vượt quá giới hạn 2 MB. Vui lòng nói ngắn gọn 3–7 giây hoặc nhập câu chữ.",
    };
  }

  const mimeType = detectAudioMimeFromMagicBytes(bytes);
  if (!mimeType) {
    return {
      ok: false,
      code: "INVALID_AUDIO_MIME",
      message:
        "Định dạng audio không hợp lệ hoặc không được hỗ trợ. Vui lòng ghi âm lại hoặc nhập câu chữ.",
    };
  }

  // Ưu tiên thời lượng đọc được từ container phía server; chỉ fallback client khi không đọc được.
  const serverDuration = readServerDuration(bytes, mimeType);
  const effectiveDurationMs =
    serverDuration?.durationMs ?? clientDurationMs ?? null;

  let validatedDurationMs: number | null = null;
  if (
    typeof effectiveDurationMs === "number" &&
    Number.isFinite(effectiveDurationMs)
  ) {
    if (
      effectiveDurationMs < MIN_AUDIO_DURATION_MS ||
      effectiveDurationMs > MAX_AUDIO_DURATION_MS
    ) {
      return {
        ok: false,
        code: "AUDIO_DURATION_INVALID",
        message:
          "Thời lượng ghi âm không hợp lệ (hỗ trợ 0,8–10 giây, khuyến nghị 3–7 giây). Vui lòng ghi lại hoặc nhập câu chữ.",
      };
    }
    validatedDurationMs = Math.round(effectiveDurationMs);
  }

  const durationSource: AudioDurationSource = serverDuration
    ? serverDuration.source
    : validatedDurationMs !== null
      ? "client"
      : "none";

  return {
    ok: true,
    mimeType,
    sizeBytes: bytes.length,
    durationMs: validatedDurationMs,
    durationSource,
  };
}

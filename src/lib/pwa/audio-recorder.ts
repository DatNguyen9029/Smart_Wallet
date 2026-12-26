/**
 * Helper ghi âm đa nền tảng (Android Chrome & iOS Safari) — KHÔNG dùng Web Speech API (D-08).
 * - Kiểm tra động bằng MediaRecorder.isTypeSupported().
 * - Luôn dừng toàn bộ MediaStreamTrack sau khi dừng/hủy.
 */

export const MAX_CLIENT_AUDIO_BYTES = 2 * 1024 * 1024;
export const SOFT_STOP_DURATION_MS = 8_000;
export const MIN_CLIENT_DURATION_MS = 800;
export const RECORDER_AUDIO_BITS_PER_SECOND = 128_000;
export const MIC_WARMUP_MS = 250;
export const STOP_TAIL_MS = 350;

export const VOICE_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

export function isRecordingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

export function detectBestRecorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") {
    return undefined;
  }
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

export function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore track stop errors
    }
  }
}

export function getExtensionForMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a")) return "m4a";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("wav")) return "wav";
  return "webm";
}

export function mapMicErrorToVietnamese(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Bạn chưa cấp quyền microphone (hoặc đã thu hồi quyền). Hãy bật quyền micro trong cài đặt trình duyệt hoặc chuyển sang nhập câu chữ.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "Không tìm thấy microphone trên thiết bị. Vui lòng sử dụng ô nhập câu chữ dự phòng.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Microphone đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại hoặc nhập câu chữ.";
    }
  }
  return "Không thể bắt đầu ghi âm trên trình duyệt này. Bạn có thể chuyển sang nhập câu chữ.";
}

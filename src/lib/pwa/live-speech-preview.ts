/**
 * Lớp xem trước nhận dạng giọng nói theo thời gian thực (live caption preview).
 * - CHỈ đóng vai trò hiển thị chữ ngay khi người dùng đang nói (D-08).
 * - STT chính thức có thẩm quyền vẫn luôn là Cloudflare Workers AI Whisper (/api/ai/parse-voice).
 * - Không bao giờ ghi transcript ra console.log (INV-07).
 */

export type LiveSpeechStatus =
  | "idle"
  | "listening"
  | "unsupported"
  | "fallback_chunk"
  | "stopped";

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isLiveSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

/**
 * Phát hiện thiết bị di động (Android / iOS / iPadOS) để TẮT SpeechRecognition song song,
 * ngăn tranh chấp phần cứng microphone với MediaRecorder trên Android Chrome (Q3).
 */
export function isMobileSpeechDevice(
  explicitUserAgent?: string,
  explicitMaxTouchPoints?: number
): boolean {
  const nav =
    typeof navigator !== "undefined" ? navigator : undefined;
  const ua = explicitUserAgent ?? nav?.userAgent ?? "";
  if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) {
    return true;
  }
  const touchPoints = explicitMaxTouchPoints ?? nav?.maxTouchPoints ?? 0;
  if (/Macintosh/i.test(ua) && touchPoints > 1) {
    return true;
  }
  return false;
}

/**
 * Chỉ bật phụ đề xem trước trực tiếp (SpeechRecognition) trên trình duyệt PC/Desktop có hỗ trợ.
 * Trên thiết bị di động luôn trả về `false` để ưu tiên 100% micro cho MediaRecorder -> Whisper (< 5s).
 */
export function isDesktopLiveSpeechEligible(): boolean {
  return isLiveSpeechSupported() && !isMobileSpeechDevice();
}

export function mergeLiveTranscript(
  finalSegments: readonly string[],
  interimText: string
): string {
  const parts: string[] = [];
  for (const seg of finalSegments) {
    const clean = seg.trim();
    if (clean) parts.push(clean);
  }
  const cleanInterim = interimText.trim();
  if (cleanInterim) parts.push(cleanInterim);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function tokenizeLiveWords(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  return clean.split(/\s+/);
}

export interface LiveSpeechCallbacks {
  lang?: string;
  onTranscript: (state: {
    finalText: string;
    interimText: string;
    combinedText: string;
  }) => void;
  onStatusChange: (status: LiveSpeechStatus) => void;
}

export interface LiveSpeechSession {
  start: () => boolean;
  stop: () => void;
  abort: () => void;
}

const FALLBACK_ERRORS = new Set([
  "audio-capture",
  "not-allowed",
  "service-not-allowed",
  "network",
]);

export function createLiveSpeechSession(
  callbacks: LiveSpeechCallbacks
): LiveSpeechSession {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    return {
      start: () => {
        callbacks.onStatusChange("unsupported");
        return false;
      },
      stop: () => {},
      abort: () => {},
    };
  }

  let recognition: SpeechRecognitionLike | null = null;
  let active = false;
  let fallbackTriggered = false;
  const committedFinals: string[] = [];
  let sessionFinals: string[] = [];
  let lastInterim = "";

  const emitTranscript = (interim: string) => {
    lastInterim = interim;
    const allFinals = [...committedFinals, ...sessionFinals];
    const finalText = mergeLiveTranscript(allFinals, "");
    const combinedText = mergeLiveTranscript(allFinals, interim);
    callbacks.onTranscript({
      finalText,
      interimText: interim.trim(),
      combinedText,
    });
  };

  const detachAndCreate = (): SpeechRecognitionLike => {
    const inst = new Ctor();
    inst.lang = callbacks.lang ?? "vi-VN";
    inst.continuous = true;
    inst.interimResults = true;
    inst.maxAlternatives = 1;

    inst.onstart = () => {
      if (active && !fallbackTriggered) {
        callbacks.onStatusChange("listening");
      }
    };

    inst.onresult = (event) => {
      if (!active || fallbackTriggered) return;
      const nextFinals: string[] = [];
      let nextInterim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript?.trim() ?? "";
        if (!text) continue;
        if (result.isFinal) {
          nextFinals.push(text);
        } else {
          nextInterim = nextInterim ? `${nextInterim} ${text}` : text;
        }
      }
      sessionFinals = nextFinals;
      emitTranscript(nextInterim);
    };

    inst.onerror = (event) => {
      if (!active) return;
      if (FALLBACK_ERRORS.has(event.error)) {
        fallbackTriggered = true;
        active = false;
        callbacks.onStatusChange("fallback_chunk");
        try {
          inst.abort();
        } catch {
          // ignore
        }
      }
    };

    inst.onend = () => {
      if (!active || fallbackTriggered) {
        if (!fallbackTriggered) {
          callbacks.onStatusChange("stopped");
        }
        return;
      }

      // Gộp các câu đã chốt trước khi tự khởi động lại (Chrome mobile hay tự ngắt giữa câu)
      if (sessionFinals.length > 0) {
        committedFinals.push(...sessionFinals);
        sessionFinals = [];
      } else if (lastInterim.trim()) {
        committedFinals.push(lastInterim.trim());
        lastInterim = "";
      }

      try {
        recognition = detachAndCreate();
        recognition.start();
      } catch {
        active = false;
        callbacks.onStatusChange("fallback_chunk");
      }
    };

    return inst;
  };

  return {
    start: () => {
      if (active) return true;
      committedFinals.length = 0;
      sessionFinals = [];
      lastInterim = "";
      fallbackTriggered = false;
      active = true;
      try {
        recognition = detachAndCreate();
        recognition.start();
        callbacks.onStatusChange("listening");
        return true;
      } catch {
        active = false;
        callbacks.onStatusChange("fallback_chunk");
        return false;
      }
    },
    stop: () => {
      active = false;
      if (recognition) {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
        recognition = null;
      }
      callbacks.onStatusChange("stopped");
    },
    abort: () => {
      active = false;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          // ignore
        }
        recognition = null;
      }
      callbacks.onStatusChange("stopped");
    },
  };
}

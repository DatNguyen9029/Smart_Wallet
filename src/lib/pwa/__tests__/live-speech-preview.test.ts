import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLiveSpeechSession,
  isDesktopLiveSpeechEligible,
  isLiveSpeechSupported,
  isMobileSpeechDevice,
  mergeLiveTranscript,
  tokenizeLiveWords,
  type LiveSpeechStatus,
  type SpeechRecognitionLike,
} from "@/lib/pwa/live-speech-preview";

describe("live-speech-preview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gộp câu chốt và chữ tạm thời gọn gàng, không thừa khoảng trắng", () => {
    expect(mergeLiveTranscript(["Sáng nay", " ăn phở "], " bốn lăm ")).toBe(
      "Sáng nay ăn phở bốn lăm"
    );
    expect(mergeLiveTranscript([], "  ")).toBe("");
    expect(tokenizeLiveWords("  Sáng   nay ăn phở  ")).toEqual([
      "Sáng",
      "nay",
      "ăn",
      "phở",
    ]);
    expect(tokenizeLiveWords("   ")).toEqual([]);
  });

  it("trả unsupported an toàn trong môi trường Node/không có SpeechRecognition", () => {
    expect(isLiveSpeechSupported()).toBe(false);
    const statuses: LiveSpeechStatus[] = [];
    const session = createLiveSpeechSession({
      onTranscript: () => {},
      onStatusChange: (s) => statuses.push(s),
    });
    expect(session.start()).toBe(false);
    expect(statuses).toEqual(["unsupported"]);
  });

  it("xử lý luồng interim/final, tự restart khi onend sớm và dừng sạch", () => {
    const instances: SpeechRecognitionLike[] = [];

    class MockRecognition implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => {
        this.onstart?.();
      });
      stop = vi.fn(() => {
        this.onend?.();
      });
      abort = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    vi.stubGlobal("window", { SpeechRecognition: MockRecognition });
    expect(isLiveSpeechSupported()).toBe(true);

    const updates: Array<{ finalText: string; interimText: string; combinedText: string }> = [];
    const statuses: LiveSpeechStatus[] = [];

    const session = createLiveSpeechSession({
      lang: "vi-VN",
      onTranscript: (u) => updates.push(u),
      onStatusChange: (s) => statuses.push(s),
    });

    expect(session.start()).toBe(true);
    expect(instances).toHaveLength(1);
    expect(instances[0].lang).toBe("vi-VN");

    instances[0].onresult?.({
      resultIndex: 0,
      results: {
        length: 2,
        0: { isFinal: true, length: 1, 0: { transcript: "Sáng nay ăn phở" } },
        1: { isFinal: false, length: 1, 0: { transcript: "bốn lăm" } },
      },
    });

    expect(updates[0]).toEqual({
      finalText: "Sáng nay ăn phở",
      interimText: "bốn lăm",
      combinedText: "Sáng nay ăn phở bốn lăm",
    });

    // Mô phỏng Chrome tự ngắt giữa câu -> tự restart giữ nguyên text đã chốt
    instances[0].onend?.();
    expect(instances).toHaveLength(2);

    instances[1].onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: { isFinal: true, length: 1, 0: { transcript: "bốn lăm ngàn" } },
      },
    });

    expect(updates[1].combinedText).toBe("Sáng nay ăn phở bốn lăm ngàn");

    session.stop();
    expect(statuses[statuses.length - 1]).toBe("stopped");
  });

  it("chuyển sang fallback_chunk khi gặp lỗi audio-capture", () => {
    const failingInstances: FailingRecognition[] = [];
    class FailingRecognition implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        failingInstances.push(this);
      }
    }
    vi.stubGlobal("window", { webkitSpeechRecognition: FailingRecognition });

    const statuses: LiveSpeechStatus[] = [];
    const session = createLiveSpeechSession({
      onTranscript: () => {},
      onStatusChange: (s) => statuses.push(s),
    });

    session.start();
    const inst = failingInstances[0];
    inst?.onerror?.({ error: "audio-capture" });
    expect(statuses).toContain("fallback_chunk");
    expect(inst?.abort).toHaveBeenCalledTimes(1);
  });

  it("tắt SpeechRecognition song song trên Android/iOS nhưng giữ bật trên PC/Desktop Chrome (Q3)", () => {
    expect(
      isMobileSpeechDevice(
        "Mozilla/5.0 (Linux; Android 15; Redmi Note 15) AppleWebKit/537.36 Chrome/134.0 Mobile Safari/537.36",
        5
      )
    ).toBe(true);
    expect(
      isMobileSpeechDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1",
        5
      )
    ).toBe(true);
    // iPadOS desktop-mode UA
    expect(
      isMobileSpeechDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        5
      )
    ).toBe(true);
    // Windows PC Chrome
    expect(
      isMobileSpeechDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36",
        0
      )
    ).toBe(false);

    class StubRecognition implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart = null;
      onresult = null;
      onerror = null;
      onend = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
    }

    vi.stubGlobal("window", { SpeechRecognition: StubRecognition });
    vi.stubGlobal("navigator", {
      userAgent:
        "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/134.0 Mobile Safari/537.36",
      maxTouchPoints: 5,
    });
    expect(isDesktopLiveSpeechEligible()).toBe(false);

    vi.stubGlobal("navigator", {
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36",
      maxTouchPoints: 0,
    });
    expect(isDesktopLiveSpeechEligible()).toBe(true);
  });
});

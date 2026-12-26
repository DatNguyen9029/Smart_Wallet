"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Captions,
  CheckCircle2,
  Keyboard,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  WifiOff,
} from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategorySelector } from "@/components/categories/CategorySelector";
import { AnimatedSuccessCheck } from "@/components/ui/AnimatedSuccessCheck";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import { AudioFileDropzone } from "@/components/voice/AudioFileDropzone";
import {
  formatVnd,
  formatVndToThousands,
  parseVndThousandsInput,
} from "@/lib/format/currency";
import { formatVnDateWithWeekday } from "@/lib/format/date";
import { prepareAudioForStt } from "@/lib/pwa/audio-processor";
import {
  MAX_CLIENT_AUDIO_BYTES,
  MIC_WARMUP_MS,
  MIN_CLIENT_DURATION_MS,
  RECORDER_AUDIO_BITS_PER_SECOND,
  SOFT_STOP_DURATION_MS,
  STOP_TAIL_MS,
  VOICE_AUDIO_CONSTRAINTS,
  detectBestRecorderMime,
  getExtensionForMime,
  isRecordingSupported,
  mapMicErrorToVietnamese,
  stopMediaStream,
} from "@/lib/pwa/audio-recorder";
import {
  createLivePcmSampler,
  type LivePcmSampler,
} from "@/lib/pwa/live-pcm-sampler";
import {
  createLiveSpeechSession,
  tokenizeLiveWords,
  type LiveSpeechSession,
  type LiveSpeechStatus,
} from "@/lib/pwa/live-speech-preview";
import {
  deleteOfflineTextDraft,
  listOfflineTextDrafts,
  saveOfflineTextDraft,
  type OfflineTextDraft,
} from "@/lib/pwa/offline-drafts";

const LIVE_CAPTION_STORAGE_KEY = "smart_wallet_live_caption_v1";
const WAVE_BAR_COUNT = 16;
const EMPTY_WAVE = Array<number>(WAVE_BAR_COUNT).fill(10);
const SNAPSHOT_DELAYS_MS = [2500, 5000] as const;

const THINKING_STATES = [
  "Đang chuẩn hóa WAV 16 kHz...",
  "Whisper v3 Turbo đang đối chiếu âm thanh...",
  "Llama 3.3 70B đang trích xuất giao dịch...",
] as const;

const QUICK_EXAMPLES = [
  "Sáng nay ăn phở bốn lăm ngàn",
  "Highlands ly trà sữa 55 cành",
  "Đổ xăng 50k hôm qua",
  "Nhận lương 8 triệu",
] as const;

interface CategoryOption {
  id: string;
  name: string;
  type: "expense" | "income";
  is_default: boolean;
  icon?: string | null;
}

interface ConflictCandidate {
  categoryId: string;
  categoryName: string;
  matchedPattern: string;
  matchType: "merchant" | "keyword";
}

interface DraftPayload {
  requestId: string;
  inputMode: "voice" | "text";
  status: "ready_for_review" | "needs_clarification" | "rejected";
  outcome: "extract" | "clarify" | "reject";
  reasonCode: string;
  transcript: string;
  draft: {
    transactionType: "expense" | "income" | null;
    amountVnd: number | null;
    categoryId: string | null;
    categoryName: string | null;
    categorySource:
      | "merchant_mapping"
      | "keyword_mapping"
      | "llm_suggestion"
      | "fallback_other"
      | null;
    transactionDate: string | null;
    dateStatus: "exact" | "unknown";
    note: string;
  };
  warnings: string[];
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
  clarificationQuestion: string | null;
  meta: {
    sttLatencyMs: number | null;
    llmLatencyMs: number;
    totalLatencyMs: number;
  };
}

type UiStage =
  | "idle"
  | "preparing"
  | "recording"
  | "finishing"
  | "uploading"
  | "processing"
  | "review"
  | "rejected"
  | "confirming"
  | "saved";

interface VoiceExpenseWorkbenchProps {
  initialCategories: CategoryOption[];
}

const WARNING_LABELS: Record<string, string> = {
  AMOUNT_OUT_OF_REFERENCE_RANGE:
    "Số tiền nằm ngoài ngưỡng tham chiếu 1.000 – 10.000.000 VND. Vui lòng kiểm tra kỹ.",
  DATE_UNKNOWN:
    "Chưa xác định được ngày cụ thể — giao dịch sẽ lưu ở nhóm 'Chưa xác định ngày'.",
  MAPPING_CONFLICT:
    "Phát hiện nhiều quy tắc danh mục xung đột. Vui lòng chọn đúng danh mục.",
  FUTURE_DATE_BLOCKED:
    "Ngày tương lai bị chặn. Vui lòng chọn ngày hôm nay hoặc trước đó.",
};

const REJECT_LABELS: Record<string, string> = {
  MULTIPLE_TRANSACTIONS:
    "Câu nói chứa nhiều giao dịch cùng lúc. Vui lòng nói hoặc nhập từng giao dịch một.",
  NOT_A_TRANSACTION:
    "Câu này không phải là giao dịch tài chính. Hãy thử ví dụ: 'Sáng nay ăn phở bốn lăm ngàn'.",
  UNINTELLIGIBLE:
    "Chưa nghe rõ nội dung giao dịch. Vui lòng ghi âm lại nơi yên tĩnh hoặc nhập câu chữ.",
};

function readInitialLiveCaptionPref(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = window.localStorage.getItem(LIVE_CAPTION_STORAGE_KEY);
    if (val === "0") return false;
    return true;
  } catch {
    return true;
  }
}

export function VoiceExpenseWorkbench({
  initialCategories,
}: VoiceExpenseWorkbenchProps) {
  const [stage, setStage] = useState<UiStage>("idle");
  const [mode, setMode] = useState<"voice" | "text">("voice");
  const [textInput, setTextInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(EMPTY_WAVE);
  const [categories, setCategories] =
    useState<CategoryOption[]>(initialCategories);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineTextDraft[]>([]);

  // Phụ đề trực tiếp theo thời gian thực (lớp xem trước — STT chính vẫn là Whisper P-01)
  const [livePreviewEnabled, setLivePreviewEnabled] = useState<boolean>(() =>
    readInitialLiveCaptionPref()
  );
  const [liveSpeechStatus, setLiveSpeechStatus] =
    useState<LiveSpeechStatus>("idle");
  const [liveSource, setLiveSource] = useState<"speech" | "whisper" | null>(
    null
  );
  const [liveFinalText, setLiveFinalText] = useState("");
  const [liveInterimText, setLiveInterimText] = useState("");
  const [thinkingIdx, setThinkingIdx] = useState(0);

  // Xem lại tạm thời bản ghi âm trong bộ nhớ (tự thu hồi URL khi hủy/đóng — INV-07/INV-08)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioMetaLabel, setAudioMetaLabel] = useState<string | null>(null);
  const [audioTooQuiet, setAudioTooQuiet] = useState(false);

  // Dữ liệu bản nháp hiện tại để người dùng kiểm tra & chỉnh sửa (INV-01)
  const [currentResult, setCurrentResult] = useState<DraftPayload | null>(null);
  const [editableTranscript, setEditableTranscript] = useState("");
  const [editType, setEditType] = useState<"expense" | "income">("expense");
  const [editAmount, setEditAmount] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editDateStatus, setEditDateStatus] = useState<"exact" | "unknown">(
    "exact"
  );
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");
  const [savedSummary, setSavedSummary] = useState<{
    amountVnd: number;
    note: string;
    replayed: boolean;
  } | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const warmupTimerRef = useRef<number | null>(null);
  const tailTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const micLevelRef = useRef<number>(0);

  const liveSessionRef = useRef<LiveSpeechSession | null>(null);
  const pcmSamplerRef = useRef<LivePcmSampler | null>(null);
  const snapshotTimersRef = useRef<number[]>([]);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewQuotaHitRef = useRef<boolean>(false);
  const liveTranscriptRef = useRef<string>("");
  const whisperFallbackStartedRef = useRef<boolean>(false);

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setAudioPreviewUrl(null);
    setAudioMetaLabel(null);
    setAudioTooQuiet(false);
  }, []);

  const clearLiveSnapshots = useCallback(() => {
    for (const id of snapshotTimersRef.current) {
      window.clearTimeout(id);
    }
    snapshotTimersRef.current = [];
    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
      previewAbortRef.current = null;
    }
  }, []);

  const stopLiveHelpers = useCallback(
    (abortSpeech = false) => {
      clearLiveSnapshots();
      if (liveSessionRef.current) {
        if (abortSpeech) liveSessionRef.current.abort();
        else liveSessionRef.current.stop();
        liveSessionRef.current = null;
      }
      if (pcmSamplerRef.current) {
        pcmSamplerRef.current.stop();
        pcmSamplerRef.current = null;
      }
      whisperFallbackStartedRef.current = false;
    },
    [clearLiveSnapshots]
  );

  const resetLiveTranscript = useCallback(() => {
    liveTranscriptRef.current = "";
    setLiveFinalText("");
    setLiveInterimText("");
    setLiveSource(null);
    setLiveSpeechStatus("idle");
  }, []);

  const scheduleWhisperFallback = useCallback(() => {
    if (
      !livePreviewEnabled ||
      whisperFallbackStartedRef.current ||
      previewQuotaHitRef.current
    ) {
      return;
    }
    whisperFallbackStartedRef.current = true;
    setLiveSource("whisper");

    for (const delay of SNAPSHOT_DELAYS_MS) {
      const id = window.setTimeout(() => {
        if (
          cancelledRef.current ||
          previewQuotaHitRef.current ||
          !navigator.onLine ||
          !pcmSamplerRef.current
        ) {
          return;
        }
        if (micLevelRef.current < 12) return;
        const wavBlob = pcmSamplerRef.current.exportWavSnapshot(6.5);
        if (!wavBlob || wavBlob.size > MAX_CLIENT_AUDIO_BYTES) return;

        previewAbortRef.current?.abort();
        const controller = new AbortController();
        previewAbortRef.current = controller;

        const fd = new FormData();
        fd.append("audio", wavBlob, "preview.wav");

        fetch("/api/ai/stt-preview", {
          method: "POST",
          body: fd,
          signal: controller.signal,
        })
          .then((res) => res.json().catch(() => null))
          .then((json) => {
            if (controller.signal.aborted || !json) return;
            if (!json.ok && json.error?.code === "PROVIDER_QUOTA_EXCEEDED") {
              previewQuotaHitRef.current = true;
              clearLiveSnapshots();
              return;
            }
            const text =
              typeof json.data?.transcript === "string"
                ? json.data.transcript.trim()
                : "";
            if (text) {
              liveTranscriptRef.current = text;
              setLiveFinalText(text);
              setLiveInterimText("");
            }
          })
          .catch(() => {
            // Bỏ qua lỗi xem trước để không làm gián đoạn ghi âm chính
          });
      }, delay);
      snapshotTimersRef.current.push(id);
    }
  }, [clearLiveSnapshots, livePreviewEnabled]);

  const toggleLivePreview = () => {
    setLivePreviewEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(LIVE_CAPTION_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const refreshOfflineDrafts = useCallback(async () => {
    try {
      const items = await listOfflineTextDrafts();
      setOfflineDrafts(items);
    } catch {
      // IndexedDB unavailable in restricted browsing mode
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listOfflineTextDrafts()
      .then((items) => {
        if (!cancelled) setOfflineDrafts(items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (categories.length > 0) return;
    fetch("/api/categories")
      .then((res) => res.json())
      .then((json) => {
        if (json?.ok && Array.isArray(json.data?.categories)) {
          setCategories(json.data.categories);
        }
      })
      .catch(() => {});
  }, [categories.length]);

  useEffect(() => {
    if (stage !== "uploading" && stage !== "processing") return;
    const id = window.setInterval(() => {
      setThinkingIdx((prev) => (prev + 1) % THINKING_STATES.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, [stage]);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pcmSamplerRef.current) {
      pcmSamplerRef.current.stop();
      pcmSamplerRef.current = null;
    }
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    micLevelRef.current = 0;
    setMicLevel(0);
    setWaveBars(EMPTY_WAVE);
  }, []);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (warmupTimerRef.current !== null) {
      window.clearTimeout(warmupTimerRef.current);
      warmupTimerRef.current = null;
    }
    if (tailTimerRef.current !== null) {
      window.clearTimeout(tailTimerRef.current);
      tailTimerRef.current = null;
    }
  }, []);

  const cleanupRecording = useCallback(
    (abortSpeech = false) => {
      clearTimers();
      stopLiveHelpers(abortSpeech);
      stopMeter();
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      recorderRef.current = null;
    },
    [clearTimers, stopLiveHelpers, stopMeter]
  );

  const startMeter = useCallback((stream: MediaStream) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      meterCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      // Gắn PCM sampler thầm lặng để sẵn sàng chụp snapshot fallback nếu Web Speech lỗi
      pcmSamplerRef.current = createLivePcmSampler(ctx, source);

      const timeData = new Uint8Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let frameCount = 0;

      const tick = () => {
        analyser.getByteTimeDomainData(timeData);
        let peak = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const v = Math.abs(timeData[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        const level = Math.min(100, Math.round(peak * 170));
        micLevelRef.current = level;

        frameCount += 1;
        if (frameCount % 2 === 0) {
          analyser.getByteFrequencyData(freqData);
          const bars: number[] = [];
          const step = Math.max(1, Math.floor((freqData.length * 0.7) / WAVE_BAR_COUNT));
          for (let b = 0; b < WAVE_BAR_COUNT; b += 1) {
            const idx = Math.min(freqData.length - 1, b * step);
            const normalized = freqData[idx] / 255;
            const boosted = Math.max(
              10,
              Math.min(100, Math.round(normalized * 100 * 1.2 + level * 0.15))
            );
            bars.push(boosted);
          }
          setMicLevel(level);
          setWaveBars(bars);
        }

        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Bỏ qua nếu thiết bị không hỗ trợ VU meter
    }
  }, []);

  // Dừng ghi an toàn khi người dùng chuyển app / khóa màn hình (AGENTS.md §6.5)
  useEffect(() => {
    function handleVisibilityChange() {
      if (
        document.hidden &&
        (recorderRef.current?.state === "recording" ||
          warmupTimerRef.current !== null ||
          tailTimerRef.current !== null)
      ) {
        cancelledRef.current = true;
        if (recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
        cleanupRecording(true);
        setStage("idle");
        setErrorMsg(
          "Đã dừng ghi âm do bạn chuyển ứng dụng hoặc khóa màn hình. Vui lòng thử lại."
        );
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      cleanupRecording(true);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [cleanupRecording]);

  const populateDraftForm = useCallback(
    (payload: DraftPayload) => {
      setCurrentResult(payload);
      setEditableTranscript(payload.transcript);

      if (payload.status === "rejected") {
        setStage("rejected");
        return;
      }

      const nextType = payload.draft.transactionType ?? "expense";
      setEditType(nextType);
      setEditAmount(
        payload.draft.amountVnd !== null
          ? formatVndToThousands(payload.draft.amountVnd)
          : ""
      );

      const matchedCat =
        payload.draft.categoryId ??
        categories.find((c) => c.type === nextType)?.id ??
        "";
      setEditCategoryId(matchedCat);
      setEditDateStatus(payload.draft.dateStatus);
      setEditDate(payload.draft.transactionDate ?? "");
      setEditNote(payload.draft.note);
      setStage("review");
    },
    [categories]
  );

  const submitTextQuery = useCallback(
    async (
      text: string,
      existingRequestId?: string,
      keepAudioPreview = false,
      recoveryNotice?: string
    ) => {
      const cleanText = text.trim();
      if (cleanText.length < 2) {
        setErrorMsg("Vui lòng nhập mô tả giao dịch ít nhất 2 ký tự.");
        return;
      }

      setErrorMsg(null);
      setErrorCode(null);
      setNoticeMsg(recoveryNotice ?? null);
      setSavedSummary(null);
      if (!keepAudioPreview) {
        revokePreviewUrl();
      }

      const requestId = existingRequestId ?? crypto.randomUUID();

      if (!navigator.onLine) {
        try {
          await saveOfflineTextDraft(requestId, cleanText);
          await refreshOfflineDrafts();
          setTextInput("");
          setErrorMsg(
            "Đang ngoại tuyến — đã lưu bản nháp câu chữ trên thiết bị (tối đa 24 giờ). Khi có mạng, bạn hãy chủ động bấm 'Gửi lại'."
          );
        } catch {
          setErrorMsg("Không thể lưu bản nháp ngoại tuyến trên trình duyệt này.");
        }
        return;
      }

      setThinkingIdx(2);
      setStage("processing");
      try {
        const res = await fetch("/api/ai/parse-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: cleanText,
            request_id: requestId,
            captured_at: new Date().toISOString(),
          }),
        });
        const json = await res.json().catch(() => null);

        if (!res.ok || !json?.ok) {
          setErrorCode(json?.error?.code ?? "INTERNAL_ERROR");
          setErrorMsg(
            json?.error?.message ??
              "Không thể trích xuất giao dịch từ câu chữ này."
          );
          setStage("idle");
          return;
        }

        if (existingRequestId) {
          await deleteOfflineTextDraft(existingRequestId);
          await refreshOfflineDrafts();
        }
        setTextInput("");
        populateDraftForm(json.data as DraftPayload);
      } catch {
        setStage("idle");
        setErrorMsg("Mất kết nối khi gọi AI. Vui lòng thử lại sau.");
      }
    },
    [populateDraftForm, refreshOfflineDrafts, revokePreviewUrl]
  );

  const submitVoiceBlob = useCallback(
    async (rawBlob: Blob, durationMs: number, liveFallbackText = "") => {
      setErrorMsg(null);
      setErrorCode(null);
      setNoticeMsg(null);

      if (rawBlob.size === 0) {
        setStage("idle");
        setErrorMsg("Bản ghi âm rỗng. Vui lòng ghi âm lại hoặc nhập câu chữ.");
        return;
      }
      if (durationMs < MIN_CLIENT_DURATION_MS) {
        setStage("idle");
        setErrorMsg(
          "Bản ghi âm quá ngắn (dưới 0,8 giây). Hãy bấm nói và đọc rõ câu trong 3–7 giây."
        );
        return;
      }

      setThinkingIdx(0);
      setStage("uploading");
      // Chuyển sang WAV 16 kHz mono + chuẩn hóa âm lượng + đệm 200ms im lặng đầu/cuối
      const prepared = await prepareAudioForStt(rawBlob);
      const uploadBlob = prepared.blob;
      const uploadMime = prepared.mimeType;

      // Lưu URL xem lại tạm trong RAM (sẽ revoke khi ghi mới/hủy/đóng trang)
      revokePreviewUrl();
      const nextUrl = URL.createObjectURL(uploadBlob);
      previewUrlRef.current = nextUrl;
      setAudioPreviewUrl(nextUrl);
      setAudioTooQuiet(prepared.isTooQuiet);
      setAudioMetaLabel(
        `${prepared.convertedToWav ? "WAV 16kHz" : uploadMime} · ${Math.round(uploadBlob.size / 1024)} KB`
      );

      if (uploadBlob.size > MAX_CLIENT_AUDIO_BYTES) {
        setStage("idle");
        setErrorMsg(
          "Bản ghi âm vượt quá 2 MB. Vui lòng nói ngắn gọn 3–7 giây hoặc nhập câu chữ."
        );
        return;
      }
      if (!navigator.onLine) {
        setStage("idle");
        setMode("text");
        if (liveFallbackText.trim().length >= 2) {
          setTextInput(liveFallbackText.trim());
        }
        setErrorMsg(
          "Bạn đang ngoại tuyến nên chưa gửi được audio. Hãy nhập câu chữ để lưu bản nháp offline (tối đa 24 giờ)."
        );
        return;
      }

      // Nếu thiết bị mobile bị tranh chấp micro khiến file WAV hoàn toàn im lặng nhưng có live caption
      if (
        prepared.convertedToWav &&
        prepared.peak < 0.005 &&
        liveFallbackText.trim().length >= 2
      ) {
        await submitTextQuery(
          liveFallbackText.trim(),
          undefined,
          true,
          "Âm thanh ghi âm chính bị lặng do xung đột micro hệ điều hành — đã khôi phục từ phụ đề trực tiếp. Hãy kiểm tra kỹ trước khi xác nhận."
        );
        return;
      }

      const requestId = crypto.randomUUID();
      const formData = new FormData();
      const ext = getExtensionForMime(uploadMime);
      formData.append("audio", uploadBlob, `voice.${ext}`);
      formData.append("request_id", requestId);
      formData.append("captured_at", new Date().toISOString());
      formData.append("client_duration_ms", String(Math.round(durationMs)));
      formData.append("client_mime", uploadMime);

      try {
        setThinkingIdx(1);
        const res = await fetch("/api/ai/parse-voice", {
          method: "POST",
          body: formData,
        });
        setStage("processing");
        const json = await res.json().catch(() => null);

        if (!res.ok || !json?.ok) {
          const code = json?.error?.code ?? "INTERNAL_ERROR";

          // Khôi phục an toàn nếu Whisper không nghe rõ nhưng phụ đề trực tiếp đã bắt được câu
          if (
            code === "STT_EMPTY_TRANSCRIPT" &&
            liveFallbackText.trim().length >= 2
          ) {
            await submitTextQuery(
              liveFallbackText.trim(),
              undefined,
              true,
              "Whisper chưa bắt rõ âm thanh — đã dùng phụ đề trực tiếp để tạo bản nháp. Vui lòng kiểm tra kỹ trước khi lưu."
            );
            return;
          }

          setErrorCode(code);
          setErrorMsg(
            json?.error?.message ??
              "Không xử lý được bản ghi âm. Vui lòng nghe lại hoặc nhập câu chữ."
          );
          if (code === "PROVIDER_QUOTA_EXCEEDED" || code === "STT_PROVIDER_ERROR") {
            setMode("text");
          }
          setStage("idle");
          return;
        }

        populateDraftForm(json.data as DraftPayload);
      } catch {
        setStage("idle");
        setErrorMsg(
          "Mất kết nối mạng khi gửi bản ghi âm. Bạn có thể thử lại hoặc nhập câu chữ dự phòng."
        );
      }
    },
    [populateDraftForm, revokePreviewUrl, submitTextQuery]
  );

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setErrorCode(null);
    setNoticeMsg(null);
    setSavedSummary(null);
    revokePreviewUrl();
    resetLiveTranscript();

    if (!isRecordingSupported()) {
      setMode("text");
      setErrorMsg(
        "Trình duyệt này chưa hỗ trợ ghi âm MediaRecorder. Vui lòng dùng ô nhập câu chữ dự phòng."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: VOICE_AUDIO_CONSTRAINTS,
      });
      streamRef.current = stream;
      cancelledRef.current = false;
      previewQuotaHitRef.current = false;
      whisperFallbackStartedRef.current = false;
      setStage("preparing");
      startMeter(stream);

      // Chờ ngắn 250ms để mic AGC ổn định, tránh cắt mất âm đầu ("Sáng" -> "Tháng")
      warmupTimerRef.current = window.setTimeout(() => {
        warmupTimerRef.current = null;
        if (cancelledRef.current || !streamRef.current) {
          return;
        }

        const mimeType = detectBestRecorderMime();
        const options: MediaRecorderOptions = mimeType
          ? { mimeType, audioBitsPerSecond: RECORDER_AUDIO_BITS_PER_SECOND }
          : { audioBitsPerSecond: RECORDER_AUDIO_BITS_PER_SECOND };

        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(streamRef.current, options);
        } catch {
          recorder = mimeType
            ? new MediaRecorder(streamRef.current, { mimeType })
            : new MediaRecorder(streamRef.current);
        }

        chunksRef.current = [];
        recordStartRef.current = Date.now();
        setElapsedMs(0);

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const durationMs = Date.now() - recordStartRef.current;
          const actualMime =
            recorder.mimeType ||
            mimeType ||
            chunksRef.current[0]?.type ||
            "audio/webm";
          const blob = new Blob(chunksRef.current, { type: actualMime });
          const wasCancelled = cancelledRef.current;
          const capturedLiveText = liveTranscriptRef.current;
          cleanupRecording(false);

          if (!wasCancelled) {
            void submitVoiceBlob(blob, durationMs, capturedLiveText);
          }
        };

        recorder.start(200);
        recorderRef.current = recorder;
        setStage("recording");

        // Khởi động lớp phụ đề thời gian thực (nếu người dùng bật)
        if (livePreviewEnabled) {
          const session = createLiveSpeechSession({
            lang: "vi-VN",
            onTranscript: ({ finalText, interimText, combinedText }) => {
              liveTranscriptRef.current = combinedText;
              setLiveFinalText(finalText);
              setLiveInterimText(interimText);
            },
            onStatusChange: (status) => {
              setLiveSpeechStatus(status);
              if (status === "listening") {
                setLiveSource("speech");
              } else if (
                status === "unsupported" ||
                status === "fallback_chunk"
              ) {
                scheduleWhisperFallback();
              }
            },
          });
          liveSessionRef.current = session;
          session.start();
        }

        timerRef.current = window.setInterval(() => {
          setElapsedMs(Date.now() - recordStartRef.current);
        }, 100);

        autoStopRef.current = window.setTimeout(() => {
          if (recorderRef.current?.state === "recording") {
            recorderRef.current.stop();
          }
        }, SOFT_STOP_DURATION_MS);
      }, MIC_WARMUP_MS);
    } catch (error) {
      cleanupRecording(true);
      setMode("text");
      setErrorMsg(mapMicErrorToVietnamese(error));
    }
  };

  const handleStopRecording = () => {
    if (stage !== "recording" || !recorderRef.current) return;
    if (recorderRef.current.state !== "recording") return;

    // Giữ thêm 350ms ở cuối để không cắt mất chữ cuối ("ngàn")
    setStage("finishing");
    clearLiveSnapshots();
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    tailTimerRef.current = window.setTimeout(() => {
      tailTimerRef.current = null;
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
    }, STOP_TAIL_MS);
  };

  const handleCancelRecording = () => {
    cancelledRef.current = true;
    resetLiveTranscript();
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    } else {
      cleanupRecording(true);
    }
    setStage("idle");
  };

  const handleConfirmSave = async () => {
    if (!currentResult) return;
    setErrorMsg(null);

    const parsedAmount = parseVndThousandsInput(editAmount);
    if (parsedAmount === null) {
      setErrorMsg("Vui lòng nhập số tiền nguyên dương (VND).");
      return;
    }
    if (!editCategoryId) {
      setErrorMsg("Vui lòng chọn danh mục hợp lệ.");
      return;
    }
    if (editDateStatus === "exact" && !editDate) {
      setErrorMsg(
        "Vui lòng chọn ngày giao dịch hoặc bật tùy chọn 'Chưa xác định ngày'."
      );
      return;
    }

    const editedFields: Array<
      | "transaction_type"
      | "amount_vnd"
      | "category_id"
      | "transaction_date"
      | "date_status"
      | "note"
    > = [];
    if (editType !== currentResult.draft.transactionType) {
      editedFields.push("transaction_type");
    }
    if (parsedAmount !== currentResult.draft.amountVnd) {
      editedFields.push("amount_vnd");
    }
    if (editCategoryId !== currentResult.draft.categoryId) {
      editedFields.push("category_id");
    }
    if (editDateStatus !== currentResult.draft.dateStatus) {
      editedFields.push("date_status");
    }
    if (
      editDateStatus === "exact" &&
      editDate !== currentResult.draft.transactionDate
    ) {
      editedFields.push("transaction_date");
    }
    if (editNote.trim() !== currentResult.draft.note.trim()) {
      editedFields.push("note");
    }

    const categorySource =
      editCategoryId !== currentResult.draft.categoryId
        ? "user_override"
        : (currentResult.draft.categorySource ?? "user_override");

    setStage("confirming");
    try {
      const res = await fetch("/api/transactions/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: currentResult.requestId,
          transaction_type: editType,
          amount_vnd: parsedAmount,
          category_id: editCategoryId,
          transaction_date: editDateStatus === "exact" ? editDate : null,
          date_status: editDateStatus,
          note: editNote.trim(),
          input_source:
            currentResult.inputMode === "voice" ? "voice_ai" : "text_ai",
          category_source: categorySource,
          edited_fields: editedFields,
        }),
      });
      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.ok) {
        setStage("review");
        setErrorMsg(
          json?.error?.message ?? "Không thể lưu giao dịch. Vui lòng thử lại."
        );
        return;
      }

      setSavedSummary({
        amountVnd: parsedAmount,
        note: editNote.trim(),
        replayed: Boolean(json.data?.idempotentReplay),
      });
      setCurrentResult(null);
      resetLiveTranscript();
      revokePreviewUrl();
      setStage("saved");
    } catch {
      setStage("review");
      setErrorMsg(
        "Mất kết nối khi xác nhận lưu. Bạn có thể bấm 'Xác nhận lưu' lại — hệ thống tự chống trùng giao dịch."
      );
    }
  };

  const filteredCategories = categories.filter((c) => c.type === editType);
  const isActiveMic =
    stage === "preparing" || stage === "recording" || stage === "finishing";
  const finalWords = tokenizeLiveWords(liveFinalText);
  const hasLiveCaption = Boolean(liveFinalText || liveInterimText);
  const showLiveBox =
    livePreviewEnabled &&
    (isActiveMic ||
      ((stage === "uploading" || stage === "processing") && hasLiveCaption));

  return (
    <div className="space-y-4">
      <SlidingTabs
        ariaLabel="Chọn chế độ nhập giao dịch AI"
        value={mode}
        onChange={setMode}
        items={[
          {
            value: "voice",
            label: (
              <>
                <Mic className="h-4 w-4" />
                Ghi âm AI (3–7s)
              </>
            ),
          },
          {
            value: "text",
            label: (
              <>
                <Keyboard className="h-4 w-4" />
                Nhập câu chữ
              </>
            ),
          },
        ]}
      />

      {errorMsg && (
        <div
          role="alert"
          className={`t-fade-up flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
            errorCode === "PROVIDER_QUOTA_EXCEEDED"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            {errorCode && (
              <p className="mb-0.5 text-xs font-semibold opacity-80">
                {errorCode}
              </p>
            )}
            <p>{errorMsg}</p>
          </div>
        </div>
      )}

      {noticeMsg && (
        <div
          role="status"
          className="t-fade-up flex items-start gap-2 rounded-2xl border border-teal-200 bg-teal-50/90 px-3.5 py-2.5 text-xs font-medium text-teal-900"
        >
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {stage === "saved" && savedSummary && (
        <div className="t-fade-up rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 text-center text-emerald-950 shadow-xs">
          <div className="mb-2 flex justify-center">
            <AnimatedSuccessCheck active size={52} />
          </div>
          <p className="text-sm font-bold text-emerald-800">
            {savedSummary.replayed
              ? "Giao dịch đã được lưu trước đó (chống trùng thành công)"
              : "Đã xác nhận và lưu giao dịch"}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums">
            {formatVnd(savedSummary.amountVnd)}
          </p>
          {savedSummary.note && (
            <p className="mt-0.5 text-sm text-emerald-800">
              {savedSummary.note}
            </p>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setSavedSummary(null);
                setNoticeMsg(null);
                setStage("idle");
              }}
              className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800"
            >
              <Mic className="h-4 w-4" />
              Ghi giao dịch mới
            </button>
            <Link
              href="/app/transactions"
              className="t-press inline-flex w-full items-center justify-center rounded-xl border border-emerald-300 bg-white py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              Xem lịch sử giao dịch →
            </Link>
          </div>
        </div>
      )}

      {/* Khu vực Ghi âm + Waveform + Phụ đề thời gian thực */}
      {(stage === "idle" || isActiveMic || stage === "saved") &&
        mode === "voice" && (
          <div className="space-y-4">
            <section className="t-fade-up t-stagger-1 flex flex-col items-center rounded-2xl border border-slate-200/90 bg-white p-5 text-center shadow-sm">
              <div className="flex w-full items-center justify-between gap-2 pb-1">
                <span className="text-[11px] font-medium text-slate-500">
                  Mục tiêu 3–7 giây
                </span>
                <button
                  id="toggle-live-caption"
                  type="button"
                  onClick={toggleLivePreview}
                  aria-pressed={livePreviewEnabled}
                  className={`t-press inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    livePreviewEnabled
                      ? "border-teal-200 bg-teal-50 text-teal-800"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <Captions className="h-3.5 w-3.5" />
                  Chữ trực tiếp: {livePreviewEnabled ? "Bật" : "Tắt"}
                </button>
              </div>

              <div className="relative my-5 flex h-36 w-36 items-center justify-center">
                {stage === "recording" && (
                  <>
                    <span
                      aria-hidden="true"
                      className="voice-pulse-ring absolute inset-1 rounded-full border-2 border-rose-400/70"
                    />
                    <span
                      aria-hidden="true"
                      className="voice-pulse-ring-delayed absolute inset-1 rounded-full border-2 border-rose-300/60"
                    />
                  </>
                )}

                {stage === "preparing" ? (
                  <div className="relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-amber-500 text-white shadow-lg ring-8 ring-amber-100 transition">
                    <Mic className="mb-1 h-5 w-5 animate-pulse" />
                    <span className="text-xs font-semibold">Đang mở...</span>
                  </div>
                ) : stage === "finishing" ? (
                  <div className="relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-teal-600 text-white shadow-lg ring-8 ring-teal-100 transition">
                    <Sparkles className="mb-1 h-5 w-5 animate-pulse" />
                    <span className="text-xs font-semibold">Đang chốt...</span>
                  </div>
                ) : stage === "recording" ? (
                  <button
                    id="btn-stop-recording"
                    type="button"
                    onClick={handleStopRecording}
                    className="t-press relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-600/30 ring-8 ring-rose-100 hover:bg-rose-700"
                  >
                    <Square className="mb-1 h-5 w-5 fill-current" />
                    <span className="text-base font-bold tabular-nums">
                      {(elapsedMs / 1000).toFixed(1)}s
                    </span>
                    <span className="text-[10px] opacity-90">Bấm để dừng</span>
                  </button>
                ) : (
                  <button
                    id="btn-start-recording"
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="t-press relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-lg shadow-teal-700/25 ring-[10px] ring-teal-50 hover:from-teal-700 hover:to-emerald-700"
                  >
                    <Mic className="mb-1 h-6 w-6" strokeWidth={2.2} />
                    <span className="text-sm font-bold">Bấm nói</span>
                    <span className="text-[10px] opacity-90">3–7 giây</span>
                  </button>
                )}
              </div>

              {isActiveMic ? (
                <div className="w-full max-w-xs space-y-3">
                  {/* Sóng âm 16 cột trực tiếp */}
                  <div
                    className="flex h-11 items-center justify-center gap-1 rounded-xl bg-slate-50 px-3 ring-1 ring-inset ring-slate-200/80"
                    aria-hidden="true"
                  >
                    {waveBars.map((heightPct, idx) => (
                      <span
                        key={idx}
                        className={`w-1.5 rounded-full transition-[height,background-color] duration-75 ${
                          stage === "recording"
                            ? heightPct > 45
                              ? "bg-teal-500"
                              : "bg-teal-400/75"
                            : "bg-amber-400/80"
                        }`}
                        style={{ height: `${Math.max(12, Math.min(100, heightPct))}%` }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                    <span>
                      {stage === "preparing"
                        ? "Chờ micro ổn định..."
                        : stage === "finishing"
                          ? "Đang giữ đuôi âm thanh..."
                          : "Hãy nói rõ gần micro"}
                    </span>
                    <span className="tabular-nums">{micLevel}%</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCancelRecording}
                    className="text-xs font-semibold text-slate-500 underline hover:text-slate-800"
                  >
                    Hủy ghi âm
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-slate-500">
                    Hiện chữ trực tiếp khi nói, sau đó đối chiếu lại bằng{" "}
                    <strong className="text-slate-700">
                      Whisper v3 Turbo (WAV 16 kHz)
                    </strong>{" "}
                    để độ chính xác cao nhất.
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {QUICK_EXAMPLES.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => {
                          setMode("text");
                          setTextInput(example);
                        }}
                        className="t-press rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
                      >
                        “{example}”
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Hộp phụ đề trực tiếp theo thời gian thực */}
            {showLiveBox && (
              <section
                aria-live="polite"
                className="t-fade-up space-y-2 rounded-2xl border border-teal-200/90 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isActiveMic
                          ? "animate-pulse bg-emerald-500"
                          : "bg-teal-500"
                      }`}
                    />
                    {liveSource === "whisper"
                      ? "Whisper trực tiếp · Xem trước"
                      : liveSpeechStatus === "listening"
                        ? "Trực tiếp · Xem trước"
                        : "Đang lắng nghe..."}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400">
                    Tạm thời — sẽ chốt sau khi dừng
                  </span>
                </div>

                <div className="min-h-[3.25rem] rounded-xl bg-slate-50/90 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900">
                  {hasLiveCaption ? (
                    <p>
                      {finalWords.map((word, idx) => (
                        <span key={`${idx}-${word}`} className="t-stream-w">
                          {word}{" "}
                        </span>
                      ))}
                      {liveInterimText && (
                        <span className="italic text-teal-700">
                          {liveInterimText}{" "}
                        </span>
                      )}
                      {isActiveMic && (
                        <span className="live-caret" aria-hidden="true" />
                      )}
                    </p>
                  ) : (
                    <p className="text-xs italic text-slate-400">
                      Hãy bắt đầu nói, chữ sẽ xuất hiện tại đây theo thời gian
                      thực...{" "}
                      {isActiveMic && (
                        <span className="live-caret" aria-hidden="true" />
                      )}
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Kéo thả file ghi âm */}
            {!isActiveMic && (
              <section className="t-fade-up t-stagger-2 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <p className="mb-2.5 text-xs font-semibold text-slate-700">
                  Hoặc tải lên file ghi âm có sẵn
                </p>
                <AudioFileDropzone
                  onAudioFileReady={(file, durationMs) => {
                    void submitVoiceBlob(file, durationMs);
                  }}
                  onError={(msg) => {
                    setErrorCode("INVALID_AUDIO_FILE");
                    setErrorMsg(msg);
                  }}
                />
              </section>
            )}
          </div>
        )}

      {(stage === "idle" || stage === "saved") && mode === "text" && (
        <section className="t-fade-up t-stagger-1 space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <label
            htmlFor="ai-text-input"
            className="block text-sm font-semibold text-slate-800"
          >
            Nhập một câu mô tả giao dịch tiếng Việt
          </label>
          <textarea
            id="ai-text-input"
            rows={3}
            maxLength={300}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Ví dụ: Sáng nay quất ly cafe hết 10 ngàn"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setTextInput(example)}
                className="t-press rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
              >
                {example}
              </button>
            ))}
          </div>
          <button
            id="btn-submit-ai-text"
            type="button"
            onClick={() => void submitTextQuery(textInput)}
            className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <Sparkles className="h-4 w-4" />
            Phân tích giao dịch
          </button>
        </section>
      )}

      {/* Trình nghe lại tạm thời nếu vừa ghi âm bị lỗi */}
      {stage === "idle" && audioPreviewUrl && (
        <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Nghe lại bản ghi gần nhất
            </span>
            {audioMetaLabel && <span>{audioMetaLabel}</span>}
          </div>
          <audio controls src={audioPreviewUrl} className="w-full" />
          {audioTooQuiet && (
            <p className="text-xs text-amber-700">
              Âm lượng micro hơi nhỏ — hãy nói gần micro hơn hoặc kiểm tra lại
              mức thu âm của thiết bị.
            </p>
          )}
        </section>
      )}

      {/* Trạng thái xử lý tường minh với hiệu ứng shimmer t-think */}
      {(stage === "uploading" || stage === "processing") && (
        <div className="space-y-3">
          {showLiveBox && (
            <section
              aria-live="polite"
              className="rounded-2xl border border-teal-200/80 bg-white px-4 py-3 text-sm text-slate-800 shadow-xs"
            >
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                Phụ đề bạn vừa nói
              </p>
              <p className="leading-relaxed">
                {finalWords.join(" ")} {liveInterimText}
              </p>
            </section>
          )}
          <section className="rounded-2xl border border-teal-200 bg-teal-50/80 p-6 text-center">
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" />
            <p className="t-think text-sm font-semibold">
              <span
                className="t-think-text"
                data-text={THINKING_STATES[thinkingIdx]}
              >
                {THINKING_STATES[thinkingIdx]}
              </span>
            </p>
            <p className="mt-1.5 text-xs text-teal-800/80">
              Chưa có giao dịch nào được lưu tự động.
            </p>
          </section>
        </div>
      )}

      {/* Kết quả Từ chối ngoài phạm vi (reject) */}
      {stage === "rejected" && currentResult && (
        <section className="t-fade-up space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-xs">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            Không thể tạo bản nháp ({currentResult.reasonCode})
          </p>
          <p className="text-sm font-medium text-amber-950">
            {REJECT_LABELS[currentResult.reasonCode] ??
              "Câu này nằm ngoài phạm vi xử lý giao dịch đơn."}
          </p>

          {audioPreviewUrl && (
            <div className="space-y-1 rounded-lg bg-white/80 p-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span>Nghe lại bản ghi âm</span>
                {audioMetaLabel && <span>{audioMetaLabel}</span>}
              </div>
              <audio controls src={audioPreviewUrl} className="w-full" />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="reject-transcript-edit"
              className="block text-xs font-semibold text-amber-900"
            >
              Sửa nhanh câu nhận dạng nếu bị nghe nhầm:
            </label>
            <div className="flex gap-2">
              <input
                id="reject-transcript-edit"
                type="text"
                value={editableTranscript}
                onChange={(e) => setEditableTranscript(e.target.value)}
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={() =>
                  void submitTextQuery(editableTranscript, undefined, true)
                }
                className="shrink-0 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Phân tích lại
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCurrentResult(null);
              resetLiveTranscript();
              revokePreviewUrl();
              setStage("idle");
            }}
            className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-700 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
          >
            <RotateCcw className="h-4 w-4" />
            Ghi âm lại
          </button>
        </section>
      )}

      {/* Bản nháp & Hỏi làm rõ (Human-in-the-loop — INV-01) */}
      {(stage === "review" || stage === "confirming") && currentResult && (
        <section className="t-fade-up space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                {currentResult.status === "needs_clarification"
                  ? "Cần bạn làm rõ thông tin"
                  : "Bản nháp chờ xác nhận"}
              </p>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                {(currentResult.meta.totalLatencyMs / 1000).toFixed(1)}s
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Sửa câu nhận dạng"
                  value={editableTranscript}
                  onChange={(e) => setEditableTranscript(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    void submitTextQuery(editableTranscript, undefined, true)
                  }
                  className="t-press shrink-0 rounded-lg border border-teal-700 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                >
                  Phân tích lại
                </button>
              </div>
              {editableTranscript.trim() !== currentResult.transcript.trim() && (
                <p className="text-[11px] text-teal-700">
                  Bấm <strong>Phân tích lại</strong> để AI trích xuất lại từ câu
                  bạn vừa sửa.
                </p>
              )}
            </div>

            {audioPreviewUrl && (
              <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="font-medium">Nghe lại bản ghi âm</span>
                  {audioMetaLabel && <span>{audioMetaLabel}</span>}
                </div>
                <audio controls src={audioPreviewUrl} className="w-full" />
                {audioTooQuiet && (
                  <p className="text-[11px] text-amber-700">
                    Âm lượng gốc hơi nhỏ — lần sau hãy nói gần micro hơn để STT
                    chính xác tối đa.
                  </p>
                )}
              </div>
            )}
          </div>

          {currentResult.clarificationQuestion && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <strong>Cần bổ sung:</strong>{" "}
              {currentResult.clarificationQuestion}
            </div>
          )}

          {currentResult.warnings.length > 0 && (
            <ul className="space-y-1.5">
              {currentResult.warnings.map((w) => (
                <li
                  key={w}
                  className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs text-amber-900"
                >
                  {WARNING_LABELS[w] ?? w}
                </li>
              ))}
            </ul>
          )}

          {currentResult.mappingConflict &&
            currentResult.conflictCandidates.length > 0 && (
              <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-3">
                <p className="text-xs font-semibold text-orange-900">
                  Chọn danh mục phù hợp (phát hiện xung đột mapping):
                </p>
                <div className="flex flex-wrap gap-2">
                  {currentResult.conflictCandidates.map((cand) => {
                    const matchedCat = categories.find(
                      (c) => c.id === cand.categoryId
                    );
                    return (
                      <button
                        key={cand.categoryId}
                        type="button"
                        onClick={() => setEditCategoryId(cand.categoryId)}
                        className={`t-press inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          editCategoryId === cand.categoryId
                            ? "bg-teal-700 text-white"
                            : "border border-orange-300 bg-white text-orange-900 hover:bg-orange-100"
                        }`}
                      >
                        <CategoryIconBadge
                          icon={matchedCat?.icon}
                          categoryName={cand.categoryName}
                          categoryType={editType}
                          size="xs"
                        />
                        {cand.categoryName} ({cand.matchedPattern})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditType("expense");
                  const first = categories.find((c) => c.type === "expense");
                  if (first) setEditCategoryId(first.id);
                }}
                className={`t-press rounded-xl border py-2 text-sm font-semibold ${
                  editType === "expense"
                    ? "border-rose-600 bg-rose-50 text-rose-700"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                Chi tiêu
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditType("income");
                  const first = categories.find((c) => c.type === "income");
                  if (first) setEditCategoryId(first.id);
                }}
                className={`t-press rounded-xl border py-2 text-sm font-semibold ${
                  editType === "income"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                Thu nhập
              </button>
            </div>

            <div>
              <label
                htmlFor="draft-amount"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Số tiền (đơn vị: nghìn đồng)
              </label>
              <VndAmountInput
                id="draft-amount"
                value={editAmount}
                onChange={setEditAmount}
                placeholder="Ví dụ: 45 hoặc 2 + 3 (= 5.000 VND)"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">
                Danh mục
              </span>
              <CategorySelector
                categories={filteredCategories}
                value={editCategoryId}
                onChange={setEditCategoryId}
                ariaLabel="Chọn danh mục cho bản nháp AI"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="draft-date"
                  className="text-xs font-semibold text-slate-700"
                >
                  Ngày giao dịch
                </label>
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={editDateStatus === "unknown"}
                    onChange={(e) => {
                      const unknown = e.target.checked;
                      setEditDateStatus(unknown ? "unknown" : "exact");
                      if (unknown) setEditDate("");
                    }}
                  />
                  Chưa xác định ngày
                </label>
              </div>
              {editDateStatus === "exact" && (
                <div className="space-y-1">
                  <input
                    id="draft-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                  {editDate && (
                    <p className="text-[11px] font-medium text-teal-700">
                      {formatVnDateWithWeekday(editDate)}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="draft-note"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Ghi chú
              </label>
              <input
                id="draft-note"
                type="text"
                maxLength={300}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={stage === "confirming"}
              onClick={() => {
                setCurrentResult(null);
                resetLiveTranscript();
                revokePreviewUrl();
                setNoticeMsg(null);
                setStage("idle");
                setErrorMsg(null);
              }}
              className="t-press w-1/3 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={stage === "confirming"}
              onClick={() => void handleConfirmSave()}
              className="t-press inline-flex w-2/3 items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {stage === "confirming" ? "Đang lưu..." : "Xác nhận lưu"}
            </button>
          </div>
        </section>
      )}

      {/* Danh sách bản nháp ngoại tuyến (IndexedDB TTL ≤ 24h — chỉ gửi khi người dùng bấm) */}
      {offlineDrafts.length > 0 && (
        <section className="t-fade-up space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-900">
            <WifiOff className="h-3.5 w-3.5" />
            Bản nháp chưa đồng bộ ({offlineDrafts.length})
          </h2>
          <ul className="space-y-2">
            {offlineDrafts.map((item) => (
              <li
                key={item.requestId}
                className="t-card-hover rounded-xl border border-amber-200 bg-white p-3 text-sm"
              >
                <p className="text-slate-800">{item.text}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void submitTextQuery(item.text, item.requestId)}
                    className="t-press inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Send className="h-3 w-3" />
                    Gửi lại
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteOfflineTextDraft(item.requestId);
                      await refreshOfflineDrafts();
                    }}
                    className="t-press inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    <Trash2 className="h-3 w-3" />
                    Xóa
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

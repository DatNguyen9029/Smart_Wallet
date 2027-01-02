"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Mic,
  PenLine,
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
import { PaperDatePicker } from "@/components/ui/PaperDatePicker";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import { AudioFileDropzone } from "@/components/voice/AudioFileDropzone";
import {
  formatVnd,
  formatVndNumber,
  parseVndInput,
} from "@/lib/format/currency";
import { getTodayVnDate, isFutureVnDate } from "@/lib/rules/date-normalizer";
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
  createLiveSpeechSession,
  isDesktopLiveSpeechEligible,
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

const WAVE_BAR_COUNT = 16;
const EMPTY_WAVE = Array<number>(WAVE_BAR_COUNT).fill(10);
const EXAMPLE_SENTENCE = "Sáng nay ăn phở bốn lăm ngàn";
const QUICK_AMOUNT_CHIPS = [
  20_000, 30_000, 50_000, 100_000, 200_000, 500_000,
] as const;

// Ngưỡng cảnh báo trực tiếp khi đang ghi âm
const QUIET_LIVE_MIC_LEVEL = 6;
const LIVE_MIC_HINT_DELAY_MS = 1_200;
const LIVE_CLIP_HINT_DELAY_MS = 400;

// Timeout phía client để tránh treo UI khi rớt mạng ngầm (NFR-05)
const VOICE_FETCH_TIMEOUT_MS = 45_000;
const TEXT_FETCH_TIMEOUT_MS = 35_000;
const CONFIRM_FETCH_TIMEOUT_MS = 20_000;

const THINKING_STATES = [
  "Đang tải bản ghi âm...",
  "Đang nghe lại câu bạn nói...",
  "Đang điền bản nháp giao dịch...",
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

interface DraftFieldsPayload {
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
}

interface RawDraftAlternativePayload {
  pipelineStatus: "ready_for_review" | "needs_clarification" | "rejected";
  outcome: "extract" | "clarify" | "reject";
  reasonCode: string;
  draft: DraftFieldsPayload;
  warnings: string[];
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
  clarificationQuestion: string | null;
}

interface DraftPayload {
  requestId: string;
  inputMode: "voice" | "text";
  status: "ready_for_review" | "needs_clarification" | "rejected";
  outcome: "extract" | "clarify" | "reject";
  reasonCode: string;
  transcript: string;
  suggestedTranscript?: string | null;
  rawAlternative?: RawDraftAlternativePayload | null;
  suggestedAlternative?: RawDraftAlternativePayload | null;
  draft: DraftFieldsPayload;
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
    "Số tiền nằm ngoài ngưỡng tham chiếu 1.000 – 10.000.000 đ. Vui lòng kiểm tra kỹ.",
  DATE_UNKNOWN:
    "Chưa xác định được ngày cụ thể. Giao dịch sẽ lưu ở nhóm 'Chưa xác định ngày'.",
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
    "Chưa nghe rõ nội dung giao dịch. Vui lòng ghi âm lại nơi yên tĩnh hoặc sửa câu nhận dạng bên dưới.",
};

function resolveDraftCategoryId(
  categories: CategoryOption[],
  txType: "expense" | "income",
  preferredId?: string | null,
  preferredName?: string | null
): string {
  const typed = categories.filter((c) => c.type === txType);
  if (preferredId && typed.some((c) => c.id === preferredId)) {
    return preferredId;
  }
  if (preferredName && preferredName.trim()) {
    const norm = preferredName.trim().toLowerCase();
    const byName = typed.find((c) => c.name.trim().toLowerCase() === norm);
    if (byName) return byName.id;
  }
  const fallbackName = txType === "expense" ? "chi khác" : "thu khác";
  const otherCat = typed.find(
    (c) => c.name.trim().toLowerCase() === fallbackName
  );
  if (otherCat) return otherCat.id;
  return typed[0]?.id ?? "";
}

interface AudioQualityFlags {
  tooQuiet: boolean;
  tooNoisy: boolean;
  clipped: boolean;
  analysisAvailable: boolean;
}

function AudioQualityNotices({
  quality,
  compact = false,
}: {
  quality: AudioQualityFlags;
  compact?: boolean;
}) {
  if (!quality.analysisAvailable) return null;
  const notices: string[] = [];
  if (quality.tooQuiet) {
    notices.push(
      "Âm lượng gốc hơi nhỏ. Lần sau hãy nói gần micro hơn để nhận dạng chính xác hơn."
    );
  }
  if (quality.tooNoisy) {
    notices.push(
      "Có vẻ bạn đang ở nơi ồn. Hãy thử ghi lại gần micro hơn ở nơi yên tĩnh hoặc nhập câu chữ để nhận dạng chính xác hơn."
    );
  }
  if (quality.clipped) {
    notices.push(
      "Âm thanh quá lớn nên có thể bị rè. Hãy nói nhỏ hơn hoặc để micro xa hơn một chút."
    );
  }
  if (notices.length === 0) return null;

  return (
    <ul
      className={`space-y-1 text-amber-700 ${
        compact ? "text-[11px]" : "text-xs"
      }`}
    >
      {notices.map((notice) => (
        <li key={notice}>{notice}</li>
      ))}
    </ul>
  );
}

export function VoiceExpenseWorkbench({
  initialCategories,
}: VoiceExpenseWorkbenchProps) {
  const [stage, setStage] = useState<UiStage>("idle");
  const [textFallbackOpen, setTextFallbackOpen] = useState(false);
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

  // Phụ đề trực tiếp chỉ bật trên PC/Desktop (tránh tranh chấp micro trên Android — Q3)
  const [desktopLiveSpeechEnabled, setDesktopLiveSpeechEnabled] =
    useState(false);
  const [liveSpeechStatus, setLiveSpeechStatus] =
    useState<LiveSpeechStatus>("idle");
  const [liveFinalText, setLiveFinalText] = useState("");
  const [liveInterimText, setLiveInterimText] = useState("");
  const [thinkingIdx, setThinkingIdx] = useState(0);

  // Xem lại tạm thời bản ghi âm trong bộ nhớ (tự thu hồi URL khi hủy/đóng — INV-07/INV-08)
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioMetaLabel, setAudioMetaLabel] = useState<string | null>(null);
  const [audioQuality, setAudioQuality] = useState<AudioQualityFlags | null>(
    null
  );
  const [canRetryAudio, setCanRetryAudio] = useState(false);
  const [liveMicHint, setLiveMicHint] = useState<"quiet" | "loud" | null>(null);

  // Dữ liệu bản nháp hiện tại & trạng thái chọn gợi ý "Ý bạn là: ..." (0ms switch — Q1)
  const [currentResult, setCurrentResult] = useState<DraftPayload | null>(null);
  const [transcriptChoice, setTranscriptChoice] = useState<"restored" | "raw">(
    "restored"
  );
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
  const isStartingRef = useRef<boolean>(false);
  const isConfirmingRef = useRef<boolean>(false);
  const parseAbortRef = useRef<AbortController | null>(null);
  const lastAudioRef = useRef<{
    blob: Blob;
    durationMs: number | null;
    liveFallbackText: string;
  } | null>(null);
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
  const liveMicHintRef = useRef<"quiet" | "loud" | null>(null);
  const quietSinceRef = useRef<number | null>(null);
  const clippingSinceRef = useRef<number | null>(null);
  const autoFocusedRequestIdRef = useRef<string | null>(null);

  const liveSessionRef = useRef<LiveSpeechSession | null>(null);
  const liveTranscriptRef = useRef<string>("");

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    lastAudioRef.current = null;
    setCanRetryAudio(false);
    setAudioPreviewUrl(null);
    setAudioMetaLabel(null);
    setAudioQuality(null);
  }, []);

  const stopLiveHelpers = useCallback((abortSpeech = false) => {
    if (liveSessionRef.current) {
      if (abortSpeech) liveSessionRef.current.abort();
      else liveSessionRef.current.stop();
      liveSessionRef.current = null;
    }
  }, []);

  const resetLiveTranscript = useCallback(() => {
    liveTranscriptRef.current = "";
    setLiveFinalText("");
    setLiveInterimText("");
    setLiveSpeechStatus("idle");
    setDesktopLiveSpeechEnabled(false);
  }, []);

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
    }, 1500);
    return () => window.clearInterval(id);
  }, [stage]);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    micLevelRef.current = 0;
    liveMicHintRef.current = null;
    quietSinceRef.current = null;
    clippingSinceRef.current = null;
    setMicLevel(0);
    setWaveBars(EMPTY_WAVE);
    setLiveMicHint(null);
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
      isStartingRef.current = false;
    },
    [clearTimers, stopLiveHelpers, stopMeter]
  );

  const handleCancelProcessing = useCallback(() => {
    if (parseAbortRef.current) {
      parseAbortRef.current.abort();
      parseAbortRef.current = null;
    }
    setStage("idle");
    if (lastAudioRef.current) {
      setNoticeMsg(
        "Đã hủy chờ xử lý. Bạn có thể bấm 'Thử gửi lại bản ghi này' hoặc nhập câu chữ."
      );
    } else {
      setNoticeMsg("Đã hủy chờ xử lý.");
    }
  }, []);

  const startMeter = useCallback((stream: MediaStream) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      meterCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const timeData = new Uint8Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let frameCount = 0;

      const tick = () => {
        analyser.getByteTimeDomainData(timeData);
        let peak = 0;
        let clippedSamples = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const sample = timeData[i];
          const v = Math.abs(sample - 128) / 128;
          if (v > peak) peak = v;
          if (sample === 0 || sample === 255) clippedSamples += 1;
        }
        const level = Math.min(100, Math.round(peak * 170));
        micLevelRef.current = level;

        // Cảnh báo trực tiếp khi ghi âm: quá nhỏ kéo dài hoặc bị rè (clipping)
        const now = performance.now();
        if (recorderRef.current?.state !== "recording") {
          quietSinceRef.current = null;
          clippingSinceRef.current = null;
        } else {
          if (level < QUIET_LIVE_MIC_LEVEL) {
            if (quietSinceRef.current === null) quietSinceRef.current = now;
          } else {
            quietSinceRef.current = null;
          }
          if (clippedSamples >= 2) {
            if (clippingSinceRef.current === null) {
              clippingSinceRef.current = now;
            }
          } else {
            clippingSinceRef.current = null;
          }

          let nextHint: "quiet" | "loud" | null = null;
          if (
            clippingSinceRef.current !== null &&
            now - clippingSinceRef.current >= LIVE_CLIP_HINT_DELAY_MS
          ) {
            nextHint = "loud";
          } else if (
            quietSinceRef.current !== null &&
            now - quietSinceRef.current >= LIVE_MIC_HINT_DELAY_MS
          ) {
            nextHint = "quiet";
          }
          if (liveMicHintRef.current !== nextHint) {
            liveMicHintRef.current = nextHint;
            setLiveMicHint(nextHint);
          }
        }

        frameCount += 1;
        if (frameCount % 2 === 0) {
          analyser.getByteFrequencyData(freqData);
          const bars: number[] = [];
          const step = Math.max(
            1,
            Math.floor((freqData.length * 0.7) / WAVE_BAR_COUNT)
          );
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
      if (parseAbortRef.current) {
        parseAbortRef.current.abort();
        parseAbortRef.current = null;
      }
      cleanupRecording(true);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      lastAudioRef.current = null;
    };
  }, [cleanupRecording]);

  // Tự focus ô số tiền đúng 1 lần khi mở phiếu nháp chưa có số tiền (vd: "Đổ xăng" — Q4)
  useEffect(() => {
    if (
      stage === "review" &&
      currentResult &&
      currentResult.draft.amountVnd === null &&
      autoFocusedRequestIdRef.current !== currentResult.requestId
    ) {
      autoFocusedRequestIdRef.current = currentResult.requestId;
      const id = window.setTimeout(() => {
        document.getElementById("draft-amount")?.focus();
      }, 50);
      return () => window.clearTimeout(id);
    }
  }, [stage, currentResult]);

  const applyDraftSnapshotToForm = useCallback(
    (draftObj: DraftFieldsPayload, displayTranscript: string) => {
      setEditableTranscript(displayTranscript);
      const nextType = draftObj.transactionType ?? "expense";
      setEditType(nextType);
      setEditAmount(
        draftObj.amountVnd !== null ? formatVndNumber(draftObj.amountVnd) : ""
      );
      setEditCategoryId(
        resolveDraftCategoryId(
          categories,
          nextType,
          draftObj.categoryId,
          draftObj.categoryName
        )
      );
      setEditDateStatus(draftObj.dateStatus);
      setEditDate(draftObj.transactionDate ?? "");
      setEditNote(draftObj.note);
    },
    [categories]
  );

  const populateDraftForm = useCallback(
    (payload: DraftPayload) => {
      setCurrentResult(payload);
      const hasSuggestion = Boolean(payload.suggestedTranscript?.trim());
      setTranscriptChoice(hasSuggestion ? "restored" : "raw");
      setTextFallbackOpen(false);

      const displayTranscript = hasSuggestion
        ? payload.suggestedTranscript!
        : payload.transcript;

      if (payload.status === "rejected") {
        setEditableTranscript(payload.transcript);
        setStage("rejected");
        return;
      }

      applyDraftSnapshotToForm(payload.draft, displayTranscript);
      setStage("review");
    },
    [applyDraftSnapshotToForm]
  );

  const handleSelectTranscriptChoice = useCallback(
    (
      choice: "restored" | "raw",
      onReparseFallback?: (text: string) => void
    ) => {
      if (!currentResult) return;
      setErrorMsg(null);
      setTranscriptChoice(choice);

      if (choice === "restored" && currentResult.suggestedTranscript) {
        if (stage === "rejected") {
          if (currentResult.suggestedAlternative) {
            applyDraftSnapshotToForm(
              currentResult.suggestedAlternative.draft,
              currentResult.suggestedTranscript
            );
            setStage("review");
          } else if (
            currentResult.draft.transactionType !== null ||
            currentResult.draft.categoryId !== null
          ) {
            applyDraftSnapshotToForm(
              currentResult.draft,
              currentResult.suggestedTranscript
            );
            setStage("review");
          } else {
            onReparseFallback?.(currentResult.suggestedTranscript);
          }
          return;
        }
        if (
          currentResult.status === "rejected" &&
          currentResult.suggestedAlternative
        ) {
          applyDraftSnapshotToForm(
            currentResult.suggestedAlternative.draft,
            currentResult.suggestedTranscript
          );
          return;
        }
        applyDraftSnapshotToForm(
          currentResult.draft,
          currentResult.suggestedTranscript
        );
        return;
      }

      // choice === "raw": chuyển 0ms về bản nháp gốc mà không cần gọi lại API
      if (stage === "rejected" || currentResult.status === "rejected") {
        setEditableTranscript(currentResult.transcript);
        setStage("rejected");
        return;
      }
      if (currentResult.rawAlternative) {
        applyDraftSnapshotToForm(
          currentResult.rawAlternative.draft,
          currentResult.transcript
        );
      } else {
        setEditableTranscript(currentResult.transcript);
      }
    },
    [applyDraftSnapshotToForm, currentResult, stage]
  );

  const submitTextQuery = useCallback(
    async (
      text: string,
      existingRequestId?: string,
      keepAudioPreview = false
    ) => {
      const cleanText = text.trim();
      if (cleanText.length < 2) {
        setErrorMsg("Vui lòng nhập mô tả giao dịch ít nhất 2 ký tự.");
        return;
      }

      setErrorMsg(null);
      setErrorCode(null);
      setNoticeMsg(null);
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
            "Đang ngoại tuyến. Đã lưu bản nháp câu chữ trên thiết bị (tối đa 24 giờ). Khi có mạng, bạn hãy chủ động bấm 'Gửi lại'."
          );
        } catch {
          setErrorMsg(
            "Không thể lưu bản nháp ngoại tuyến trên trình duyệt này."
          );
        }
        return;
      }

      parseAbortRef.current?.abort();
      const controller = new AbortController();
      parseAbortRef.current = controller;
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, TEXT_FETCH_TIMEOUT_MS);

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
          signal: controller.signal,
        });
        const json = await res.json().catch(() => null);
        if (controller.signal.aborted) return;

        if (!res.ok || !json?.ok) {
          const code = json?.error?.code ?? "INTERNAL_ERROR";
          setErrorCode(code);
          setErrorMsg(
            json?.error?.message ??
              "Không thể trích xuất giao dịch từ câu chữ này."
          );
          if (code === "PROVIDER_QUOTA_EXCEEDED") {
            setTextFallbackOpen(true);
          }
          setStage("idle");
          return;
        }

        if (existingRequestId) {
          await deleteOfflineTextDraft(existingRequestId);
          await refreshOfflineDrafts();
        }
        setTextInput("");
        populateDraftForm(json.data as DraftPayload);
      } catch (err) {
        if (timedOut) {
          setStage("idle");
          setTextFallbackOpen(true);
          setErrorMsg(
            "Yêu cầu mất quá nhiều thời gian phản hồi. Vui lòng kiểm tra mạng và thử lại."
          );
          return;
        }
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        setStage("idle");
        setErrorMsg("Mất kết nối khi gọi AI. Vui lòng thử lại sau.");
      } finally {
        window.clearTimeout(timeoutId);
        if (parseAbortRef.current === controller) {
          parseAbortRef.current = null;
        }
      }
    },
    [populateDraftForm, refreshOfflineDrafts, revokePreviewUrl]
  );

  const submitVoiceBlob = useCallback(
    async (rawBlob: Blob, durationMs: number | null, liveFallbackText = "") => {
      setErrorMsg(null);
      setErrorCode(null);
      setNoticeMsg(null);

      if (rawBlob.size === 0) {
        setStage("idle");
        setErrorMsg("Bản ghi âm rỗng. Vui lòng bấm nói và ghi âm lại.");
        return;
      }
      if (durationMs !== null && durationMs < MIN_CLIENT_DURATION_MS) {
        setStage("idle");
        setErrorMsg(
          "Bản ghi âm quá ngắn (dưới 0,8 giây). Hãy bấm nói và đọc rõ câu trong 3–7 giây."
        );
        return;
      }

      setThinkingIdx(0);
      setStage("uploading");
      // Chuyển sang WAV 16 kHz mono + khử DC + cắt im lặng thừa + chuẩn hóa biên độ
      const prepared = await prepareAudioForStt(rawBlob);
      const uploadBlob = prepared.blob;
      const uploadMime = prepared.mimeType;

      // Lưu URL xem lại tạm trong RAM (sẽ revoke khi ghi mới/hủy/đóng trang)
      revokePreviewUrl();
      lastAudioRef.current = { blob: rawBlob, durationMs, liveFallbackText };
      setCanRetryAudio(true);
      const nextUrl = URL.createObjectURL(uploadBlob);
      previewUrlRef.current = nextUrl;
      setAudioPreviewUrl(nextUrl);
      setAudioQuality({
        tooQuiet: prepared.isTooQuiet,
        tooNoisy: prepared.isTooNoisy,
        clipped: prepared.isClipped,
        analysisAvailable: prepared.analysisAvailable,
      });
      setAudioMetaLabel(
        durationMs !== null
          ? `Bản ghi âm, ${Math.max(1, Math.round(durationMs / 1000))} giây`
          : "Bản ghi âm"
      );

      if (uploadBlob.size > MAX_CLIENT_AUDIO_BYTES) {
        setStage("idle");
        setTextFallbackOpen(true);
        setErrorMsg(
          "Bản ghi âm vượt quá 2 MB. Vui lòng nói ngắn gọn 3–7 giây hoặc nhập câu chữ bên dưới."
        );
        return;
      }
      if (!navigator.onLine) {
        setStage("idle");
        setTextFallbackOpen(true);
        if (liveFallbackText.trim().length >= 2) {
          setTextInput(liveFallbackText.trim());
        }
        setErrorMsg(
          "Bạn đang ngoại tuyến nên chưa gửi được bản ghi âm. Hãy nhập câu chữ để lưu bản nháp ngoại tuyến (tối đa 24 giờ)."
        );
        return;
      }

      if (
        prepared.convertedToWav &&
        prepared.peak < 0.005 &&
        liveFallbackText.trim().length >= 2
      ) {
        setStage("idle");
        setTextInput(liveFallbackText.trim());
        setTextFallbackOpen(true);
        setNoticeMsg(
          "Bản ghi âm bị lặng do ứng dụng khác đang dùng micro. Sổ đã điền sẵn chữ hiện trực tiếp bên dưới — hãy kiểm tra rồi bấm 'Điền vào phiếu nháp' nếu đúng."
        );
        return;
      }

      const requestId = crypto.randomUUID();
      const formData = new FormData();
      const ext = getExtensionForMime(uploadMime);
      formData.append("audio", uploadBlob, `voice.${ext}`);
      formData.append("request_id", requestId);
      formData.append("captured_at", new Date().toISOString());
      if (durationMs !== null) {
        formData.append("client_duration_ms", String(Math.round(durationMs)));
      }
      formData.append("client_mime", uploadMime);

      parseAbortRef.current?.abort();
      const controller = new AbortController();
      parseAbortRef.current = controller;
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, VOICE_FETCH_TIMEOUT_MS);

      try {
        setThinkingIdx(1);
        const res = await fetch("/api/ai/parse-voice", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setStage("processing");
        const json = await res.json().catch(() => null);
        if (controller.signal.aborted) return;

        if (!res.ok || !json?.ok) {
          const code = json?.error?.code ?? "INTERNAL_ERROR";

          if (
            code === "STT_EMPTY_TRANSCRIPT" &&
            liveFallbackText.trim().length >= 2
          ) {
            setErrorCode(code);
            setErrorMsg(
              json?.error?.message ??
                "Không nhận diện được lời nói rõ ràng. Vui lòng ghi âm nơi ít ồn hoặc nhập câu chữ."
            );
            setTextInput(liveFallbackText.trim());
            setNoticeMsg(
              "Chữ hiện trực tiếp ban nãy đã được điền sẵn vào ô câu chữ. Hãy kiểm tra kỹ rồi bấm 'Điền vào phiếu nháp' nếu đúng."
            );
            setTextFallbackOpen(true);
            setStage("idle");
            return;
          }

          setErrorCode(code);
          setErrorMsg(
            json?.error?.message ??
              "Không xử lý được bản ghi âm. Vui lòng thử ghi âm lại."
          );
          if (
            code === "PROVIDER_QUOTA_EXCEEDED" ||
            code === "STT_PROVIDER_ERROR" ||
            code === "STT_EMPTY_TRANSCRIPT" ||
            code === "SCHEMA_VALIDATION_FAILED" ||
            code === "INTERNAL_ERROR"
          ) {
            setTextFallbackOpen(true);
          }
          setStage("idle");
          return;
        }

        populateDraftForm(json.data as DraftPayload);
      } catch (err) {
        if (timedOut) {
          setStage("idle");
          setTextFallbackOpen(true);
          setErrorMsg(
            "Xử lý ghi âm quá thời gian chờ. Bạn có thể bấm 'Thử gửi lại bản ghi này' hoặc nhập câu chữ dự phòng."
          );
          return;
        }
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        setStage("idle");
        setTextFallbackOpen(true);
        setErrorMsg(
          "Mất kết nối mạng khi gửi bản ghi âm. Bạn có thể thử lại hoặc nhập câu chữ dự phòng."
        );
      } finally {
        window.clearTimeout(timeoutId);
        if (parseAbortRef.current === controller) {
          parseAbortRef.current = null;
        }
      }
    },
    [populateDraftForm, revokePreviewUrl]
  );

  const handleStartRecording = async () => {
    if (isStartingRef.current || recorderRef.current?.state === "recording") {
      return;
    }
    isStartingRef.current = true;
    setErrorMsg(null);
    setErrorCode(null);
    setNoticeMsg(null);
    setSavedSummary(null);
    revokePreviewUrl();
    resetLiveTranscript();
    setTextFallbackOpen(false);

    if (!isRecordingSupported()) {
      isStartingRef.current = false;
      setTextFallbackOpen(true);
      setErrorMsg(
        "Trình duyệt này chưa hỗ trợ ghi âm. Vui lòng dùng ô nhập câu chữ dự phòng."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: VOICE_AUDIO_CONSTRAINTS,
      });
      streamRef.current = stream;
      cancelledRef.current = false;
      setStage("preparing");
      startMeter(stream);

      // Chờ 180ms để mic AGC ổn định, tránh cắt mất phụ âm đầu ("Sáng", "Đổ")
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

        recorder.onerror = () => {
          cancelledRef.current = true;
          cleanupRecording(true);
          setStage("idle");
          setTextFallbackOpen(true);
          setErrorMsg(
            "Bộ ghi âm gặp sự cố bất thường. Vui lòng thử ghi âm lại hoặc nhập câu chữ dự phòng."
          );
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

        // Chỉ khởi động phụ đề xem trước trực tiếp trên PC/Desktop (Q3):
        // trên mobile tắt SpeechRecognition song song và tắt hẳn gọi ngầm /api/ai/stt-preview
        // để loại bỏ tranh chấp phần cứng micro trên Android và đạt tốc độ < 5s.
        const canUseDesktopSpeech = isDesktopLiveSpeechEligible();
        setDesktopLiveSpeechEnabled(canUseDesktopSpeech);
        if (canUseDesktopSpeech) {
          const session = createLiveSpeechSession({
            lang: "vi-VN",
            onTranscript: ({ finalText, interimText, combinedText }) => {
              liveTranscriptRef.current = combinedText;
              setLiveFinalText(finalText);
              setLiveInterimText(interimText);
            },
            onStatusChange: (status) => {
              setLiveSpeechStatus(status);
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
      setTextFallbackOpen(true);
      setErrorMsg(mapMicErrorToVietnamese(error));
    } finally {
      isStartingRef.current = false;
    }
  };

  const handleStopRecording = () => {
    if (stage !== "recording" || !recorderRef.current) return;
    if (recorderRef.current.state !== "recording") return;

    // Giữ đuôi ngắn 100ms để chốt trọn âm cuối mà vẫn giảm tối đa độ trễ
    setStage("finishing");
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
    if (!currentResult || isConfirmingRef.current) return;
    isConfirmingRef.current = true;
    setErrorMsg(null);

    const parsedAmount = parseVndInput(editAmount);
    if (parsedAmount === null) {
      isConfirmingRef.current = false;
      setErrorMsg("Vui lòng nhập số tiền lớn hơn 0 (đ).");
      return;
    }
    if (!editCategoryId) {
      isConfirmingRef.current = false;
      setErrorMsg("Vui lòng chọn danh mục hợp lệ.");
      return;
    }
    if (editDateStatus === "exact" && !editDate) {
      isConfirmingRef.current = false;
      setErrorMsg(
        "Vui lòng chọn ngày giao dịch hoặc bật tùy chọn 'Chưa xác định ngày'."
      );
      return;
    }
    if (editDateStatus === "exact" && isFutureVnDate(editDate)) {
      isConfirmingRef.current = false;
      setErrorMsg(
        "Không thể lưu ngày trong tương lai. Vui lòng chọn hôm nay hoặc ngày trước đó."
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

    const baselineForSave =
      transcriptChoice === "raw" &&
      currentResult.suggestedTranscript &&
      currentResult.rawAlternative
        ? currentResult.rawAlternative.draft
        : currentResult.status === "rejected" &&
            currentResult.suggestedAlternative
          ? currentResult.suggestedAlternative.draft
          : currentResult.draft;

    const categorySource =
      editCategoryId !== baselineForSave.categoryId
        ? "user_override"
        : (baselineForSave.categorySource ?? "user_override");

    setStage("confirming");
    const confirmController = new AbortController();
    const confirmTimeoutId = window.setTimeout(
      () => confirmController.abort(),
      CONFIRM_FETCH_TIMEOUT_MS
    );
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
        signal: confirmController.signal,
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
        "Mất kết nối hoặc quá thời gian khi xác nhận lưu. Bạn có thể bấm 'Xác nhận lưu' lại. Giao dịch sẽ không bị lưu trùng."
      );
    } finally {
      window.clearTimeout(confirmTimeoutId);
      isConfirmingRef.current = false;
    }
  };

  const filteredCategories = categories.filter((c) => c.type === editType);
  const isActiveMic =
    stage === "preparing" || stage === "recording" || stage === "finishing";
  const finalWords = tokenizeLiveWords(liveFinalText);
  const hasLiveCaption = Boolean(liveFinalText || liveInterimText);
  const showLiveBox =
    desktopLiveSpeechEnabled &&
    (isActiveMic ||
      ((stage === "uploading" || stage === "processing") && hasLiveCaption));

  const usingSuggestedFromRejected =
    transcriptChoice === "restored" &&
    currentResult?.status === "rejected" &&
    Boolean(currentResult?.suggestedAlternative);

  const usingRawAlternative =
    transcriptChoice === "raw" &&
    Boolean(currentResult?.suggestedTranscript) &&
    Boolean(currentResult?.rawAlternative);

  const activeDraft = usingSuggestedFromRejected
    ? currentResult!.suggestedAlternative!.draft
    : usingRawAlternative
      ? currentResult!.rawAlternative!.draft
      : currentResult?.draft ?? null;
  const activeStatus = usingSuggestedFromRejected
    ? currentResult!.suggestedAlternative!.pipelineStatus
    : usingRawAlternative
      ? currentResult!.rawAlternative!.pipelineStatus
      : currentResult?.status ?? "ready_for_review";
  const activeWarnings = usingSuggestedFromRejected
    ? currentResult!.suggestedAlternative!.warnings
    : usingRawAlternative
      ? currentResult!.rawAlternative!.warnings
      : currentResult?.warnings ?? [];
  const activeMappingConflict = usingSuggestedFromRejected
    ? currentResult!.suggestedAlternative!.mappingConflict
    : usingRawAlternative
      ? currentResult!.rawAlternative!.mappingConflict
      : currentResult?.mappingConflict ?? false;
  const activeConflictCandidates = usingSuggestedFromRejected
    ? currentResult!.suggestedAlternative!.conflictCandidates
    : usingRawAlternative
      ? currentResult!.rawAlternative!.conflictCandidates
      : currentResult?.conflictCandidates ?? [];
  const activeClarificationQuestion = usingSuggestedFromRejected
    ? currentResult!.suggestedAlternative!.clarificationQuestion
    : usingRawAlternative
      ? currentResult!.rawAlternative!.clarificationQuestion
      : currentResult?.clarificationQuestion ?? null;

  const activeBaselineTranscript =
    currentResult?.suggestedTranscript && transcriptChoice === "restored"
      ? currentResult.suggestedTranscript
      : currentResult?.transcript ?? "";

  const showQuickAmounts =
    activeStatus === "needs_clarification" ||
    activeDraft?.amountVnd === null ||
    editAmount.trim() === "";

  const handleToggleType = (targetType: "expense" | "income") => {
    // Không bao giờ reset danh mục khi bấm lại nút loại giao dịch đang chọn
    if (editType === targetType) return;
    setEditType(targetType);
    const preferredId =
      activeDraft?.transactionType === targetType
        ? activeDraft.categoryId
        : null;
    const preferredName =
      activeDraft?.transactionType === targetType
        ? activeDraft.categoryName
        : null;
    setEditCategoryId(
      resolveDraftCategoryId(
        categories,
        targetType,
        preferredId,
        preferredName
      )
    );
  };

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-1.5 px-1 text-[11px] leading-relaxed text-ink-soft">
        <Info className="mt-0.5 h-3 w-3 shrink-0 text-moss" />
        <span>
          AI nghe và điền bản nháp, bạn luôn xem lại và xác nhận trước khi
          lưu.
        </span>
      </p>

      {errorMsg && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
            errorCode === "PROVIDER_QUOTA_EXCEEDED"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{errorMsg}</p>
          </div>
        </div>
      )}

      {noticeMsg && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-2xl border border-teal-200 bg-teal-50/90 px-3.5 py-2.5 text-xs font-medium text-teal-900"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {stage === "saved" && savedSummary && (
        <div className="paper-card relative overflow-hidden p-6 text-center">
          <span
            aria-hidden="true"
            className="t-stamp-in paper-stamp-round absolute top-3 right-3 flex-col text-vermilion"
          >
            Đã
            <br />
            ghi
          </span>
          <div className="mb-2 flex justify-center">
            <AnimatedSuccessCheck active size={52} />
          </div>
          <p className="text-sm font-bold text-emerald-800">
            {savedSummary.replayed
              ? "Khoản này đã được ghi trước đó."
              : "Đã ghi vào sổ"}
          </p>
          <p className="font-display mt-1.5 text-3xl font-semibold tracking-tight tabular-nums text-ink">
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
              className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep"
            >
              <Mic className="h-4 w-4" />
              Ghi khoản mới
            </button>
            <Link
              href="/app/transactions"
              className="t-press inline-flex w-full items-center justify-center rounded-xl border border-line bg-card py-2 text-xs font-semibold text-moss hover:bg-paper-deep"
            >
              Xem lịch sử giao dịch
            </Link>
          </div>
        </div>
      )}

      {/* Khu vực Ghi âm + Waveform + Phụ đề trực tiếp trên PC */}
      {(stage === "idle" || isActiveMic || stage === "saved") && (
        <div className="space-y-4">
          <section className="paper-card flex flex-col items-center p-5 text-center">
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
                <div className="relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-amber-500 text-paper shadow-lg ring-8 ring-amber-100 transition">
                  <Mic className="mb-1 h-5 w-5 animate-pulse" />
                  <span className="text-xs font-semibold">Đang mở...</span>
                </div>
              ) : stage === "finishing" ? (
                <div className="relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-moss text-paper shadow-[4px_5px_0_rgba(29,27,24,0.18)] ring-8 ring-paper-deep transition">
                  <Loader2 className="mb-1 h-5 w-5 animate-spin" />
                  <span className="text-xs font-semibold">Đang chốt...</span>
                </div>
              ) : stage === "recording" ? (
                <button
                  id="btn-stop-recording"
                  type="button"
                  onClick={handleStopRecording}
                  className="t-press relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-rose-600 text-paper shadow-[4px_5px_0_rgba(29,27,24,0.18)] ring-8 ring-rose-100 hover:bg-rose-700"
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
                  className="t-press relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full bg-moss text-paper shadow-[4px_5px_0_rgba(29,27,24,0.2)] ring-8 ring-paper-deep hover:bg-moss-deep"
                >
                  <Mic className="mb-1 h-6 w-6" strokeWidth={2.2} />
                  <span className="text-sm font-bold">Bấm nói</span>
                  <span className="text-[10px] opacity-90">3–7 giây</span>
                </button>
              )}
            </div>

            {isActiveMic ? (
              <div className="w-full max-w-xs space-y-3">
                {/* Sóng âm 16 cột trực tiếp (giữ trên cả Mobile và PC) */}
                <div
                  className="flex h-11 items-center justify-center gap-1 rounded-xl bg-paper-deep/60 px-3 ring-1 ring-inset ring-line"
                  aria-hidden="true"
                >
                  {waveBars.map((heightPct, idx) => (
                    <span
                      key={idx}
                      className={`w-1.5 rounded-full transition-[height,background-color] duration-75 ${
                        stage === "recording"
                          ? heightPct > 45
                            ? "bg-moss"
                            : "bg-moss/55"
                          : "bg-amber-500/80"
                      }`}
                      style={{
                        height: `${Math.max(12, Math.min(100, heightPct))}%`,
                      }}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] font-medium text-ink-soft">
                  <span
                    aria-live="polite"
                    className={
                      stage === "recording" && liveMicHint === "loud"
                        ? "font-semibold text-rose-700"
                        : stage === "recording" && liveMicHint === "quiet"
                          ? "font-semibold text-amber-700"
                          : undefined
                    }
                  >
                    {stage === "preparing"
                      ? "Chờ micro ổn định..."
                      : stage === "finishing"
                        ? "Đang gửi xử lý..."
                        : liveMicHint === "loud"
                          ? "Âm thanh quá lớn — có thể bị rè"
                          : liveMicHint === "quiet"
                            ? "Chưa nghe rõ giọng — nói gần micro hơn"
                            : "Hãy nói rõ gần micro"}
                  </span>
                  <span className="tabular-nums">{micLevel}%</span>
                </div>

                <button
                  type="button"
                  onClick={handleCancelRecording}
                  className="text-xs font-semibold text-ink-soft underline hover:text-ink"
                >
                  Hủy ghi âm
                </button>
              </div>
            ) : (
              <p className="text-xs text-ink-soft">
                Ví dụ: “{EXAMPLE_SENTENCE}”
              </p>
            )}
          </section>

          {/* Hộp phụ đề trực tiếp theo thời gian thực (chỉ trên PC/Desktop Chrome) */}
          {showLiveBox && (
            <section aria-live="polite" className="paper-card space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isActiveMic
                        ? "animate-pulse bg-emerald-500"
                        : "bg-teal-500"
                    }`}
                  />
                  {liveSpeechStatus === "listening"
                    ? "Giọng nói trực tiếp, xem trước"
                    : "Đang lắng nghe..."}
                </span>
                <span className="text-[10px] font-medium text-ink-soft">
                  Sẽ chốt sau khi dừng
                </span>
              </div>

              <div className="ledger-lines min-h-[4.2rem] rounded-xl border border-line px-3.5 py-2 text-sm text-ink">
                {hasLiveCaption ? (
                  <p>
                    {finalWords.map((word, idx) => (
                      <span key={`${idx}-${word}`} className="t-stream-w">
                        {word}{" "}
                      </span>
                    ))}
                    {liveInterimText && (
                      <span className="italic text-vermilion">
                        {liveInterimText}{" "}
                      </span>
                    )}
                    {isActiveMic && (
                      <span className="live-caret" aria-hidden="true" />
                    )}
                  </p>
                ) : (
                  <p className="text-xs italic text-ink-soft">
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
            <section className="paper-card p-4">
              <p className="mb-2.5 text-xs font-semibold text-ink-soft">
                Hoặc tải lên bản ghi âm có sẵn
              </p>
              <AudioFileDropzone
                onAudioFileReady={(file, durationMs) => {
                  void submitVoiceBlob(file, durationMs);
                }}
                onError={(msg) => {
                  setErrorCode("INVALID_AUDIO_FILE");
                  setErrorMsg(msg);
                  setTextFallbackOpen(true);
                }}
              />
            </section>
          )}
        </div>
      )}

      {stage === "idle" && !textFallbackOpen && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setTextFallbackOpen(true)}
            className="t-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-4 py-2 text-xs font-semibold text-moss hover:bg-paper-deep"
          >
            <PenLine className="h-3.5 w-3.5" />
            Nhập câu chữ thay vì ghi âm
          </button>
        </div>
      )}

      {(stage === "idle" || stage === "saved") && textFallbackOpen && (
        <section className="paper-card space-y-3 p-5">
          <div className="flex items-start justify-between gap-2">
            <label
              htmlFor="ai-text-input"
              className="font-display block text-lg font-semibold text-ink"
            >
              Nhập câu chữ dự phòng
            </label>
            <button
              type="button"
              onClick={() => setTextFallbackOpen(false)}
              className="t-press shrink-0 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-semibold text-ink-soft hover:bg-paper-deep"
            >
              Đóng
            </button>
          </div>
          <textarea
            id="ai-text-input"
            rows={3}
            maxLength={300}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Nhập câu mô tả giao dịch..."
            className="field-paper px-3.5 py-2.5 text-sm"
          />
          <button
            id="btn-submit-ai-text"
            type="button"
            onClick={() => void submitTextQuery(textInput)}
            className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep"
          >
            <PenLine className="h-4 w-4" />
            Điền vào phiếu nháp
          </button>
        </section>
      )}

      {/* Trình nghe lại tạm thời nếu vừa ghi âm bị lỗi */}
      {stage === "idle" && audioPreviewUrl && (
        <section className="paper-card space-y-2 p-4">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span className="font-semibold text-ink">
              Nghe lại bản ghi gần nhất
            </span>
            {audioMetaLabel && <span>{audioMetaLabel}</span>}
          </div>
          <audio controls src={audioPreviewUrl} className="w-full" />
          {audioQuality && (
            <AudioQualityNotices quality={audioQuality} compact />
          )}
          {canRetryAudio && (
            <button
              type="button"
              onClick={() => {
                const last = lastAudioRef.current;
                if (last) {
                  void submitVoiceBlob(
                    last.blob,
                    last.durationMs,
                    last.liveFallbackText
                  );
                }
              }}
              className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-moss/40 bg-card py-2 text-xs font-semibold text-moss hover:bg-teal-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Thử gửi lại bản ghi này
            </button>
          )}
        </section>
      )}

      {/* Trạng thái xử lý tường minh với hiệu ứng shimmer t-think */}
      {(stage === "uploading" || stage === "processing") && (
        <div className="space-y-3">
          {showLiveBox && (
            <section
              aria-live="polite"
              className="paper-card px-4 py-3 text-sm text-ink"
            >
              <p className="mb-1 text-xs font-semibold text-teal-700">
                Phụ đề bạn vừa nói
              </p>
              <p className="leading-relaxed">
                {finalWords.join(" ")} {liveInterimText}
              </p>
            </section>
          )}
          <section className="paper-card p-6 text-center">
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
            <button
              type="button"
              onClick={handleCancelProcessing}
              className="mt-4 text-xs font-semibold text-ink-soft underline hover:text-ink"
            >
              Hủy chờ
            </button>
          </section>
        </div>
      )}

      {/* Kết quả Từ chối ngoài phạm vi (reject) */}
      {stage === "rejected" && currentResult && (
        <section className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-xs">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            Không thể tạo bản nháp
          </p>
          <p className="text-sm font-medium text-amber-950">
            {REJECT_LABELS[currentResult.reasonCode] ??
              "Câu này nằm ngoài phạm vi xử lý giao dịch đơn."}
          </p>

          {currentResult.suggestedTranscript && (
            <div className="space-y-2 rounded-xl border border-teal-300 bg-teal-50/95 p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-moss-deep">
                <Sparkles className="h-3.5 w-3.5 text-moss" />
                Ý bạn là:
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectTranscriptChoice("restored", (text) => {
                      void submitTextQuery(text, undefined, true);
                    })
                  }
                  className="t-press rounded-lg border border-moss bg-moss px-3 py-2 text-left text-xs font-semibold text-paper hover:bg-moss-deep"
                >
                  “{currentResult.suggestedTranscript}”
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTranscriptChoice("raw")}
                  className="t-press rounded-lg border border-line bg-card px-3 py-1.5 text-left text-[11px] font-medium text-ink-soft hover:bg-paper-deep"
                >
                  Giữ nguyên câu nghe được: “{currentResult.transcript}”
                </button>
              </div>
            </div>
          )}

          {audioPreviewUrl && (
            <div className="space-y-1 rounded-lg bg-card/80 p-2.5">
              <div className="flex items-center justify-between text-[11px] text-ink-soft">
                <span>Nghe lại bản ghi âm</span>
                {audioMetaLabel && <span>{audioMetaLabel}</span>}
              </div>
              <audio controls src={audioPreviewUrl} className="w-full" />
            </div>
          )}

          {audioQuality && <AudioQualityNotices quality={audioQuality} />}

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
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void submitTextQuery(editableTranscript, undefined, true);
                  }
                }}
                className="w-full rounded-lg border border-amber-300 bg-card px-3 py-1.5 text-sm text-ink outline-none focus:border-moss"
              />
              <button
                type="button"
                onClick={() =>
                  void submitTextQuery(editableTranscript, undefined, true)
                }
                className="shrink-0 rounded-lg bg-moss px-3 py-1.5 text-xs font-semibold text-paper hover:bg-moss-deep"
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
            className="t-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-700 py-2.5 text-sm font-semibold text-paper hover:bg-amber-800"
          >
            <RotateCcw className="h-4 w-4" />
            Ghi âm lại
          </button>
        </section>
      )}

      {/* Bản nháp & Hỏi làm rõ (Human-in-the-loop — INV-01) */}
      {(stage === "review" || stage === "confirming") && currentResult && (
        <section className="paper-card space-y-4 p-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                {activeStatus === "needs_clarification"
                  ? "Cần bạn làm rõ thông tin"
                  : "Phiếu nháp chờ xác nhận"}
              </h2>
              <span className="paper-stamp shrink-0 text-vermilion">
                {activeStatus === "needs_clarification"
                  ? "Hỏi thêm"
                  : "Bản nháp"}
              </span>
            </div>

            {/* Thanh gợi ý khôi phục âm vị/thanh điệu "Ý bạn là: ..." chuyển 0ms (Q1 & Q2) */}
            {currentResult.suggestedTranscript && (
              <div
                role="region"
                aria-label="Gợi ý sửa câu nhận dạng giọng nói"
                className="space-y-2 rounded-xl border border-teal-300 bg-teal-50/90 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-moss-deep">
                    <Sparkles className="h-3.5 w-3.5 text-moss" />
                    Ý bạn là:
                  </span>
                  <span className="text-[10.5px] font-medium text-teal-800">
                    Chạm để chọn ngay
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectTranscriptChoice("restored")}
                    className={`t-press rounded-lg border px-3 py-1.5 text-left text-xs font-semibold transition ${
                      transcriptChoice === "restored"
                        ? "border-moss bg-moss text-paper shadow-2xs"
                        : "border-teal-300 bg-card text-moss-deep hover:bg-teal-100/70"
                    }`}
                  >
                    “{currentResult.suggestedTranscript}”
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTranscriptChoice("raw")}
                    className={`t-press rounded-lg border px-3 py-1.5 text-left text-[11.5px] font-medium transition ${
                      transcriptChoice === "raw"
                        ? "border-moss bg-moss text-paper shadow-2xs"
                        : "border-line bg-card/85 text-ink-soft hover:bg-paper-deep"
                    }`}
                  >
                    Giữ nguyên câu gốc: “{currentResult.transcript}”
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Sửa câu nhận dạng"
                  value={editableTranscript}
                  onChange={(e) => setEditableTranscript(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void submitTextQuery(editableTranscript, undefined, true);
                    }
                  }}
                  className="w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm text-ink outline-none focus:border-moss focus:bg-card"
                />
                <button
                  type="button"
                  onClick={() =>
                    void submitTextQuery(editableTranscript, undefined, true)
                  }
                  className="t-press shrink-0 rounded-lg border border-moss/40 px-2.5 py-1.5 text-xs font-semibold text-moss hover:bg-teal-50"
                >
                  Phân tích lại
                </button>
              </div>
              {editableTranscript.trim() !== activeBaselineTranscript.trim() && (
                <p className="text-[11px] text-moss">
                  Bấm <strong>Phân tích lại</strong> để sổ đọc lại từ câu bạn
                  vừa sửa.
                </p>
              )}
            </div>

            {audioPreviewUrl && (
              <div className="space-y-1 rounded-xl border border-line bg-paper p-2.5">
                <div className="flex items-center justify-between text-[11px] text-ink-soft">
                  <span className="font-medium">Nghe lại bản ghi âm</span>
                  {audioMetaLabel && <span>{audioMetaLabel}</span>}
                </div>
                <audio controls src={audioPreviewUrl} className="w-full" />
                {audioQuality && <AudioQualityNotices quality={audioQuality} />}
              </div>
            )}
          </div>

          {activeClarificationQuestion && (
            <div className="rounded-xl border border-amber-300 border-l-4 border-l-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
              <strong>Cần bổ sung:</strong> {activeClarificationQuestion}
            </div>
          )}

          {activeWarnings.length > 0 && (
            <ul className="space-y-1.5">
              {activeWarnings.map((w) => (
                <li
                  key={w}
                  className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs text-amber-900"
                >
                  {WARNING_LABELS[w] ?? w}
                </li>
              ))}
            </ul>
          )}

          {activeMappingConflict && activeConflictCandidates.length > 0 && (
            <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-3">
              <p className="text-xs font-semibold text-orange-900">
                Chọn danh mục phù hợp:
              </p>
              <div className="flex flex-wrap gap-2">
                {activeConflictCandidates.map((cand) => {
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
                          ? "bg-moss text-paper"
                          : "border border-orange-300 bg-card text-orange-900 hover:bg-orange-100"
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
                onClick={() => handleToggleType("expense")}
                className={`t-press rounded-xl border py-2 text-sm font-semibold ${
                  editType === "expense"
                    ? "border-rose-600 bg-rose-50 text-rose-700"
                    : "border-line text-ink-soft"
                }`}
              >
                Chi tiêu
              </button>
              <button
                type="button"
                onClick={() => handleToggleType("income")}
                className={`t-press rounded-xl border py-2 text-sm font-semibold ${
                  editType === "income"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-line text-ink-soft"
                }`}
              >
                Thu nhập
              </button>
            </div>

            <div>
              <label
                htmlFor="draft-amount"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Số tiền (đ)
              </label>
              <VndAmountInput
                id="draft-amount"
                value={editAmount}
                onChange={setEditAmount}
                quickAmounts={showQuickAmounts ? QUICK_AMOUNT_CHIPS : undefined}
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-ink">
                Danh mục
              </span>
              <CategorySelector
                categories={filteredCategories}
                value={editCategoryId}
                onChange={setEditCategoryId}
                ariaLabel="Chọn danh mục cho phiếu nháp"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="draft-date"
                  className="text-xs font-semibold text-ink"
                >
                  Ngày giao dịch
                </label>
                <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                  <input
                    type="checkbox"
                    checked={editDateStatus === "unknown"}
                    onChange={(e) => {
                      const unknown = e.target.checked;
                      setEditDateStatus(unknown ? "unknown" : "exact");
                      if (unknown) {
                        setEditDate("");
                      } else if (!editDate) {
                        setEditDate(getTodayVnDate(new Date().toISOString()));
                      }
                    }}
                  />
                  Chưa xác định ngày
                </label>
              </div>
              {editDateStatus === "exact" && (
                <PaperDatePicker
                  id="draft-date"
                  ariaLabel="Chọn ngày giao dịch"
                  value={editDate}
                  todayIso={getTodayVnDate(new Date().toISOString())}
                  max={getTodayVnDate(new Date().toISOString())}
                  onChange={setEditDate}
                />
              )}
            </div>

            <div>
              <label
                htmlFor="draft-note"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Ghi chú
              </label>
              <input
                id="draft-note"
                type="text"
                maxLength={300}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="field-paper px-3.5 py-2 text-sm"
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
              className="t-press w-1/3 rounded-xl border border-line bg-card py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={stage === "confirming"}
              onClick={() => void handleConfirmSave()}
              className="t-press inline-flex w-2/3 items-center justify-center gap-1.5 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {stage === "confirming" ? "Đang ghi..." : "Ghi vào sổ"}
            </button>
          </div>
          {currentResult.meta && (
            <p className="text-center text-[10.5px] tabular-nums text-ink-soft">
              {currentResult.meta.sttLatencyMs !== null
                ? `STT ${(currentResult.meta.sttLatencyMs / 1000).toFixed(1).replace(".", ",")}s · `
                : ""}
              AI{" "}
              {(currentResult.meta.llmLatencyMs / 1000)
                .toFixed(1)
                .replace(".", ",")}
              s
            </p>
          )}
        </section>
      )}

      {/* Danh sách bản nháp ngoại tuyến (IndexedDB TTL ≤ 24h — chỉ gửi khi người dùng bấm) */}
      {offlineDrafts.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
            <WifiOff className="h-4 w-4" />
            Bản nháp chưa đồng bộ ({offlineDrafts.length})
          </h2>
          <ul className="space-y-2">
            {offlineDrafts.map((item) => (
              <li
                key={item.requestId}
                className="rounded-xl border border-amber-200 bg-card p-3 text-sm"
              >
                <p className="text-ink">{item.text}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void submitTextQuery(item.text, item.requestId)
                    }
                    className="t-press inline-flex items-center gap-1 rounded-lg bg-moss px-3 py-1 text-xs font-semibold text-paper hover:bg-moss-deep"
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
                    className="t-press inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1 text-xs font-medium text-ink-soft hover:bg-paper-deep"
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

"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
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
import {
  formatVnd,
  formatVndInput,
  formatVndNumber,
  parseVndInput,
} from "@/lib/format/currency";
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
  deleteOfflineTextDraft,
  listOfflineTextDrafts,
  saveOfflineTextDraft,
  type OfflineTextDraft,
} from "@/lib/pwa/offline-drafts";

interface CategoryOption {
  id: string;
  name: string;
  type: "expense" | "income";
  is_default: boolean;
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

export function VoiceExpenseWorkbench({
  initialCategories,
}: VoiceExpenseWorkbenchProps) {
  const [stage, setStage] = useState<UiStage>("idle");
  const [mode, setMode] = useState<"voice" | "text">("voice");
  const [textInput, setTextInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [categories, setCategories] =
    useState<CategoryOption[]>(initialCategories);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineTextDraft[]>([]);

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

  const revokePreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setAudioPreviewUrl(null);
    setAudioMetaLabel(null);
    setAudioTooQuiet(false);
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
        if (!cancelled) {
          setOfflineDrafts(items);
        }
      })
      .catch(() => {
        // IndexedDB unavailable in restricted browsing mode
      });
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

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    setMicLevel(0);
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

  const cleanupRecording = useCallback(() => {
    clearTimers();
    stopMeter();
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    recorderRef.current = null;
  }, [clearTimers, stopMeter]);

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
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = Math.abs(data[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setMicLevel(Math.min(100, Math.round(peak * 160)));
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
        cleanupRecording();
        setStage("idle");
        setErrorMsg(
          "Đã dừng ghi âm do bạn chuyển ứng dụng hoặc khóa màn hình. Vui lòng thử lại."
        );
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      cleanupRecording();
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
          ? formatVndNumber(payload.draft.amountVnd)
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

  const submitVoiceBlob = useCallback(
    async (rawBlob: Blob, durationMs: number) => {
      setErrorMsg(null);
      setErrorCode(null);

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
        setErrorMsg(
          "Bạn đang ngoại tuyến nên chưa gửi được audio. Hãy nhập câu chữ để lưu bản nháp offline (tối đa 24 giờ)."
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
        const res = await fetch("/api/ai/parse-voice", {
          method: "POST",
          body: formData,
        });
        setStage("processing");
        const json = await res.json().catch(() => null);

        if (!res.ok || !json?.ok) {
          const code = json?.error?.code ?? "INTERNAL_ERROR";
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
    [populateDraftForm, revokePreviewUrl]
  );

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setErrorCode(null);
    setSavedSummary(null);
    revokePreviewUrl();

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
          cleanupRecording();

          if (!wasCancelled) {
            void submitVoiceBlob(blob, durationMs);
          }
        };

        recorder.start(200);
        recorderRef.current = recorder;
        setStage("recording");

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
      cleanupRecording();
      setMode("text");
      setErrorMsg(mapMicErrorToVietnamese(error));
    }
  };

  const handleStopRecording = () => {
    if (stage !== "recording" || !recorderRef.current) return;
    if (recorderRef.current.state !== "recording") return;

    // Giữ thêm 350ms ở cuối để không cắt mất chữ cuối ("ngàn")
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
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    } else {
      cleanupRecording();
    }
    setStage("idle");
  };

  const submitTextQuery = async (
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
  };

  const handleConfirmSave = async () => {
    if (!currentResult) return;
    setErrorMsg(null);

    const parsedAmount = parseVndInput(editAmount);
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

  return (
    <div className="space-y-5">
      {/* Chuyển nhanh chế độ Giọng nói / Câu chữ dự phòng */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-200/60 p-1">
        <button
          type="button"
          onClick={() => setMode("voice")}
          className={`t-press inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
            mode === "voice"
              ? "bg-white text-teal-800 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Mic className="h-4 w-4" />
          Ghi âm AI (3–7s)
        </button>
        <button
          type="button"
          onClick={() => setMode("text")}
          className={`t-press inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold ${
            mode === "text"
              ? "bg-white text-teal-800 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Keyboard className="h-4 w-4" />
          Nhập câu chữ
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className={`t-fade-up flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
            errorCode === "PROVIDER_QUOTA_EXCEEDED"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-red-200 bg-red-50 text-red-700"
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

      {stage === "saved" && savedSummary && (
        <div className="t-fade-up rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950 shadow-xs">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
            {savedSummary.replayed
              ? "Giao dịch đã được lưu trước đó (chống trùng thành công)"
              : "Đã xác nhận và lưu giao dịch thành công"}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">
            {formatVnd(savedSummary.amountVnd)}
          </p>
          {savedSummary.note && (
            <p className="mt-0.5 text-sm text-emerald-800">
              {savedSummary.note}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setSavedSummary(null);
              setStage("idle");
            }}
            className="t-press mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <Mic className="h-4 w-4" />
            Ghi giao dịch mới
          </button>
          <Link
            href="/app/transactions"
            className="t-press mt-2 inline-flex w-full items-center justify-center rounded-xl border border-emerald-300 bg-white py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            Xem lịch sử giao dịch →
          </Link>
        </div>
      )}

      {/* Khu vực Ghi âm */}
      {(stage === "idle" || isActiveMic || stage === "saved") &&
        mode === "voice" && (
          <section className="t-fade-up t-stagger-1 flex flex-col items-center rounded-2xl border border-slate-200/90 bg-white p-6 text-center shadow-sm">
            <p className="text-sm text-slate-600">
              Ví dụ: <em>&ldquo;Sáng nay quất ly cafe hết 10 ngàn&rdquo;</em>
            </p>

            <div className="my-6">
              {stage === "preparing" ? (
                <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-amber-500 text-white shadow-lg ring-8 ring-amber-100 transition">
                  <Mic className="mb-1 h-5 w-5 animate-pulse" />
                  <span className="text-xs font-semibold">Đang mở...</span>
                </div>
              ) : stage === "finishing" ? (
                <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-teal-600 text-white shadow-lg ring-8 ring-teal-100 transition">
                  <Sparkles className="mb-1 h-5 w-5 animate-pulse" />
                  <span className="text-xs font-semibold">Đang chốt...</span>
                </div>
              ) : stage === "recording" ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="t-press flex h-28 w-28 animate-pulse flex-col items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-600/30 ring-[10px] ring-rose-100 hover:bg-rose-700"
                >
                  <Square className="mb-1 h-5 w-5 fill-current" />
                  <span className="text-base font-bold tabular-nums">
                    {(elapsedMs / 1000).toFixed(1)}s
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  className="t-press flex h-28 w-28 flex-col items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-lg shadow-teal-700/25 ring-[10px] ring-teal-50 hover:from-teal-700 hover:to-emerald-700"
                >
                  <Mic className="mb-1 h-6 w-6" strokeWidth={2.2} />
                  <span className="text-sm font-bold">Bấm nói</span>
                  <span className="text-[10px] opacity-90">3–7 giây</span>
                </button>
              )}
            </div>

            {isActiveMic ? (
              <div className="w-full max-w-xs space-y-2.5">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-medium text-slate-600">
                    <span>
                      {stage === "preparing"
                        ? "Chờ đèn micro ổn định..."
                        : stage === "finishing"
                          ? "Đang giữ đuôi âm thanh..."
                          : "Hãy nói rõ gần micro"}
                    </span>
                    <span>{micLevel}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-75 ${
                        micLevel > 15 ? "bg-emerald-500" : "bg-amber-400"
                      }`}
                      style={{ width: `${Math.max(4, micLevel)}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancelRecording}
                  className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
                >
                  Hủy ghi âm
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Tự chuyển sang <strong>WAV 16 kHz mono</strong>, chuẩn hóa âm
                lượng và đệm im lặng 2 đầu giúp nhận dạng tiếng Việt rõ hơn.
              </p>
            )}
          </section>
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
          <button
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

      {/* Trạng thái xử lý tường minh */}
      {(stage === "uploading" || stage === "processing") && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50 p-6 text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" />
          <p className="text-sm font-semibold text-teal-900">
            {stage === "uploading"
              ? "Đang chuẩn hóa WAV 16 kHz và tải lên..."
              : "Đang nhận dạng & trích xuất giao dịch bằng AI..."}
          </p>
          <p className="mt-1 text-xs text-teal-700">
            Chưa có giao dịch nào được lưu tự động.
          </p>
        </section>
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
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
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
                  className="shrink-0 rounded-lg border border-teal-700 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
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
                  {currentResult.conflictCandidates.map((cand) => (
                    <button
                      key={cand.categoryId}
                      type="button"
                      onClick={() => setEditCategoryId(cand.categoryId)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        editCategoryId === cand.categoryId
                          ? "bg-teal-700 text-white"
                          : "border border-orange-300 bg-white text-orange-900 hover:bg-orange-100"
                      }`}
                    >
                      {cand.categoryName} ({cand.matchedPattern})
                    </button>
                  ))}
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
                className={`rounded-xl border py-2 text-sm font-semibold ${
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
                className={`rounded-xl border py-2 text-sm font-semibold ${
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
                Số tiền (VND — số nguyên dương)
              </label>
              <div className="relative">
                <input
                  id="draft-amount"
                  type="text"
                  inputMode="numeric"
                  value={editAmount}
                  onChange={(e) => setEditAmount(formatVndInput(e.target.value))}
                  placeholder="Ví dụ: 50.000"
                  className="w-full rounded-xl border border-slate-300 py-2 pl-3.5 pr-14 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  VND
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="draft-category"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Danh mục
              </label>
              <select
                id="draft-category"
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="">-- Chọn danh mục --</option>
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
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
                <input
                  id="draft-date"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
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
                revokePreviewUrl();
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

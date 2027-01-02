"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { prepareAudioForStt } from "@/lib/pwa/audio-processor";
import {
  MAX_CLIENT_AUDIO_BYTES,
  SOFT_STOP_DURATION_MS,
  VOICE_AUDIO_CONSTRAINTS,
  detectBestRecorderMime,
  isRecordingSupported,
  mapMicErrorToVietnamese,
  stopMediaStream,
} from "@/lib/pwa/audio-recorder";

interface PromptSentence {
  id: string;
  difficulty: "clear" | "natural" | "hard";
  text: string;
}

interface RecordedPreview {
  blob: Blob;
  durationMs: number;
  url: string;
}

interface ResearchPortalProps {
  collectionEnabled: boolean;
}

export function ResearchPortal({ collectionEnabled }: ResearchPortalProps) {
  const [step, setStep] = useState<"consent" | "record" | "done">("consent");
  const [age18, setAge18] = useState(false);
  const [consentA, setConsentA] = useState(false);
  const [consentB, setConsentB] = useState(false);
  const [accentRegion, setAccentRegion] = useState<string>("");

  const [participantCode, setParticipantCode] = useState<string | null>(null);
  const [withdrawalCode, setWithdrawalCode] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<PromptSentence[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [preview, setPreview] = useState<RecordedPreview | null>(null);
  const [uploading, setUploading] = useState(false);
  const [startingSession, setStartingSession] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startRef = useRef(0);
  const cancelledRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  }, []);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  }, []);

  const cleanup = useCallback(() => {
    clearTimers();
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    recorderRef.current = null;
  }, [clearTimers]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden && recorderRef.current?.state === "recording") {
        cancelledRef.current = true;
        recorderRef.current.stop();
        cleanup();
        setRecording(false);
        setErrorMsg(
          "Đã dừng ghi âm do bạn chuyển ứng dụng hoặc khóa màn hình. Vui lòng thử ghi lại."
        );
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearTimers();
      stopMediaStream(streamRef.current);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [cleanup, clearTimers]);

  async function handleStartSession(e: React.FormEvent) {
    e.preventDefault();
    if (startingSession) return;
    setErrorMsg(null);
    if (!collectionEnabled) {
      setErrorMsg(
        "Cổng thu thập dữ liệu tạm thời đóng. Vui lòng quay lại sau."
      );
      return;
    }
    if (!age18 || !consentA) {
      setErrorMsg("Vui lòng xác nhận đủ 18 tuổi và Đồng thuận A.");
      return;
    }

    setStartingSession(true);
    try {
      const res = await fetch("/api/research/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          age_18_confirmed: true,
          consent_service_accepted: true,
          consent_research_accepted: consentB,
          accent_region: accentRegion || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không thể khởi tạo phiên thu thập.");
        return;
      }

      setParticipantCode(json.data.participantCode);
      setWithdrawalCode(json.data.withdrawalCode);
      setPrompts(json.data.prompts ?? []);
      setCurrentIdx(0);
      setStep("record");
    } catch {
      setErrorMsg("Mất kết nối khi khởi tạo phiên thu thập. Vui lòng thử lại.");
    } finally {
      setStartingSession(false);
    }
  }

  async function startClipRecord() {
    setErrorMsg(null);
    revokePreview();
    setElapsedMs(0);
    if (!isRecordingSupported()) {
      setErrorMsg("Trình duyệt chưa hỗ trợ ghi âm.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: VOICE_AUDIO_CONSTRAINTS,
      });
      streamRef.current = stream;
      const mimeType = detectBestRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      cancelledRef.current = false;
      recorder.onstart = () => {
        startRef.current = Date.now();
        timerRef.current = window.setInterval(() => {
          setElapsedMs(Date.now() - startRef.current);
        }, 100);
      };
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onerror = () => {
        cancelledRef.current = true;
        cleanup();
        setRecording(false);
        setErrorMsg("Bộ ghi âm gặp sự cố bất thường. Vui lòng thử ghi lại.");
      };
      recorder.onstop = () => {
        const dur = startRef.current > 0 ? Date.now() - startRef.current : 3000;
        const actualMime = recorder.mimeType || mimeType || "audio/webm";
        const rawBlob = new Blob(chunksRef.current, { type: actualMime });
        const wasCancelled = cancelledRef.current;
        cleanup();
        setRecording(false);
        if (wasCancelled) return;
        setElapsedMs(dur);
        if (rawBlob.size === 0) {
          setErrorMsg("Bản ghi âm rỗng. Vui lòng thử ghi lại.");
          return;
        }
        const url = URL.createObjectURL(rawBlob);
        previewUrlRef.current = url;
        setPreview({ blob: rawBlob, durationMs: dur, url });
      };
      recorder.start(200);
      recorderRef.current = recorder;
      setRecording(true);
      autoStopRef.current = window.setTimeout(() => {
        if (recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
      }, SOFT_STOP_DURATION_MS);
    } catch (err) {
      cleanup();
      setRecording(false);
      setErrorMsg(mapMicErrorToVietnamese(err));
    }
  }

  async function uploadClip(rawBlob: Blob, durationMs: number) {
    const prompt = prompts[currentIdx];
    if (!prompt || !participantCode) return;

    setErrorMsg(null);
    setUploading(true);
    try {
      const prepared = await prepareAudioForStt(rawBlob);
      if (prepared.blob.size > MAX_CLIENT_AUDIO_BYTES) {
        setErrorMsg(
          "Bản ghi âm vượt quá giới hạn 2 MB. Vui lòng nói ngắn gọn 3–7 giây."
        );
        return;
      }
      const fd = new FormData();
      fd.append("participant_code", participantCode);
      fd.append("sentence_id", prompt.id);
      fd.append("difficulty", prompt.difficulty);
      fd.append("client_duration_ms", String(Math.round(durationMs)));
      fd.append(
        "audio",
        prepared.blob,
        `${prompt.id}.${prepared.convertedToWav ? "wav" : "webm"}`
      );

      const res = await fetch("/api/research/submit", { method: "POST", body: fd });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không gửi được bản ghi âm.");
        return;
      }

      revokePreview();
      setElapsedMs(0);
      setCompletedCount((n) => n + 1);
      if (currentIdx + 1 >= prompts.length) {
        setStep("done");
      } else {
        setCurrentIdx((i) => i + 1);
      }
    } catch {
      setErrorMsg("Mất kết nối mạng khi gửi bản ghi âm. Vui lòng thử lại.");
    } finally {
      setUploading(false);
    }
  }

  const maxSec = (SOFT_STOP_DURATION_MS / 1000).toFixed(1);
  const currentSec = Math.min(elapsedMs, SOFT_STOP_DURATION_MS) / 1000;
  const progressPct =
    prompts.length > 0 ? Math.round(((currentIdx + 1) / prompts.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="paper-card p-4 text-sm text-moss-deep">
        <p className="font-bold">
          Chỉ ghi âm giọng nói — không bật camera, không quay video
        </p>
        <p className="mt-1 text-xs leading-relaxed text-moss-deep">
          Thời lượng dự kiến: <strong>~2 phút cho 10 câu ngắn</strong> (mỗi câu
          3–7 giây). Bạn được nghe lại từng bản ghi và ghi lại nếu ồn trước khi
          gửi.
        </p>
      </div>

      {!collectionEnabled && (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="font-bold">
            Cổng thu thập dữ liệu tạm thời đóng
          </p>
          <p className="mt-1 text-amber-900">Vui lòng quay lại sau.</p>
        </div>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errorMsg}
        </p>
      )}

      {step === "consent" && (
        <form
          onSubmit={handleStartSession}
          className="paper-card space-y-4 p-5"
        >
          <h2 className="font-display text-lg font-semibold text-ink">
            Thông tin &amp; Đồng thuận điện tử (A/B tách biệt)
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-ink-soft">
            <li>
              <strong>Không thu thập</strong> họ tên, email, SĐT hay dữ liệu tài
              chính thật. Dùng mã <strong>giả danh hóa</strong> (không tuyên bố
              ẩn danh tuyệt đối vì giọng nói có thể nhận diện cá nhân).
            </li>
            <li>
              Audio xử lý qua Vercel → Cloudflare Workers AI (không lưu bản sao
              ở nhà cung cấp AI; có thể dùng đơn vị xử lý phụ ngoài Việt Nam).
            </li>
            <li>
              Nếu chỉ tích Đồng thuận A mà <strong>không</strong> tích B, âm
              thanh không được lưu vào bộ dữ liệu nghiên cứu.
            </li>
            <li>
              Dữ liệu nghiên cứu lưu riêng tư tại Supabase (Singapore) và xóa
              sạch trong vòng <strong>30 ngày sau buổi bảo vệ</strong>.
            </li>
            <li>
              Bạn có quyền rút dữ liệu bất kỳ lúc nào bằng{" "}
              <Link
                href="/research/withdraw"
                className="font-semibold text-moss underline"
              >
                Mã rút lui
              </Link>{" "}
              (xử lý tối đa 7 ngày làm việc).
            </li>
          </ul>

          <div className="space-y-2.5 border-t border-line pt-3 text-sm">
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={age18}
                onChange={(e) => setAge18(e.target.checked)}
                className="mt-1"
              />
              <span>
                <strong>(Bắt buộc)</strong> Tôi xác nhận đủ 18 tuổi trở lên và
                tự nguyện tham gia.
              </span>
            </label>
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={consentA}
                onChange={(e) => setConsentA(e.target.checked)}
                className="mt-1"
              />
              <span>
                <strong>Đồng thuận A (Bắt buộc):</strong> Tôi đồng ý gửi audio
                mô phỏng qua Vercel → Cloudflare Workers AI để nhận dạng &amp;
                trích xuất thử nghiệm.
              </span>
            </label>
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={consentB}
                onChange={(e) => setConsentB(e.target.checked)}
                className="mt-1"
              />
              <span>
                <strong>Đồng thuận B (Tự nguyện):</strong> Tôi đồng ý lưu giữ
                audio, bản ghi chữ và nhãn dưới dạng giả danh hóa trong kho riêng
                tư để đánh giá luận văn.
              </span>
            </label>
          </div>

          <div>
            <label
              htmlFor="accent-region"
              className="mb-1 block text-xs font-semibold text-ink-soft"
            >
              Vùng giọng nói tự khai (tùy chọn)
            </label>
            <select
              id="accent-region"
              value={accentRegion}
              onChange={(e) => setAccentRegion(e.target.value)}
              className="field-paper px-3 py-2 text-sm"
            >
              <option value="">Không khai báo</option>
              <option value="south">Miền Nam</option>
              <option value="central">Miền Trung</option>
              <option value="north">Miền Bắc</option>
              <option value="other">Khác</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={!collectionEnabled || startingSession}
            className="w-full rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper transition hover:bg-moss-deep disabled:cursor-not-allowed disabled:bg-line"
          >
            {!collectionEnabled
              ? "Tạm thời đóng"
              : startingSession
                ? "Đang khởi tạo..."
                : "Xác nhận & bắt đầu ghi âm 10 câu"}
          </button>
        </form>
      )}

      {step === "record" && prompts[currentIdx] && (
        <section className="paper-card space-y-4 p-6 text-center">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-moss">
              <span>
                Câu {currentIdx + 1} / {prompts.length}
              </span>
              <span className="text-ink-soft">Mã: {participantCode}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-paper-deep">
              <div
                className="h-full rounded-full bg-moss transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <p className="paper-inset rounded-2xl p-4 text-base font-semibold text-ink">
            &ldquo;{prompts[currentIdx].text}&rdquo;
          </p>

          {(recording || preview) && (
            <p className="font-mono text-sm font-semibold text-ink-soft">
              {currentSec.toFixed(1)}s / {maxSec}s
            </p>
          )}

          {!preview ? (
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                if (recording && recorderRef.current?.state === "recording") {
                  recorderRef.current.stop();
                } else {
                  void startClipRecord();
                }
              }}
              className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full text-sm font-bold text-paper shadow-md transition ${
                recording
                  ? "animate-pulse bg-red-600"
                  : "bg-moss hover:bg-moss-deep"
              }`}
            >
              {recording ? "Dừng" : "Ghi âm"}
            </button>
          ) : (
            <div className="space-y-3 pt-1">
              <audio
                controls
                src={preview.url}
                className="mx-auto w-full"
                preload="metadata"
              />
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    revokePreview();
                    setElapsedMs(0);
                    setErrorMsg(null);
                  }}
                  className="rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-semibold text-ink-soft transition hover:bg-paper-deep disabled:opacity-50"
                >
                  Ghi lại câu này
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    void uploadClip(preview.blob, preview.durationMs);
                  }}
                  className="rounded-xl bg-moss px-4 py-2.5 text-sm font-semibold text-paper transition hover:bg-moss-deep disabled:opacity-50"
                >
                  {uploading ? "Đang gửi..." : "Gửi & sang câu tiếp"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {step === "done" && (
        <section className="paper-card space-y-3 p-6 text-ink">
          <h2 className="font-display text-lg font-semibold text-moss">
            Cảm ơn bạn đã hoàn thành {completedCount} câu ghi âm!
          </h2>
          <p className="text-sm">
            Hãy lưu lại hoặc chụp màn hình mã bên dưới (chỉ hiển thị một lần):
          </p>
          <div className="paper-inset rounded-2xl p-4 text-center">
            <p className="text-xs text-ink-soft">Mã người tham gia (giả danh)</p>
            <p className="font-display text-lg font-semibold text-ink">{participantCode}</p>
            <p className="mt-3 text-xs text-ink-soft">Mã rút lui dữ liệu</p>
            <p className="font-display text-xl font-semibold tracking-wider text-moss">
              {withdrawalCode}
            </p>
          </div>
          <Link
            href="/research/withdraw"
            className="inline-block text-sm font-semibold text-moss underline"
          >
            Yêu cầu rút dữ liệu
          </Link>
        </section>
      )}
    </div>
  );
}

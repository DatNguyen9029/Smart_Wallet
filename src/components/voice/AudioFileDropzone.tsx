"use client";

import { useRef, useState } from "react";
import { Check, FileAudio, Upload } from "lucide-react";
import { MAX_CLIENT_AUDIO_BYTES } from "@/lib/pwa/audio-recorder";

interface AudioFileDropzoneProps {
  disabled?: boolean;
  onAudioFileReady: (file: File, durationMs: number) => void;
  onError?: (message: string) => void;
}

const ACCEPTED_AUDIO_RE = /\.(wav|m4a|mp4|webm|ogg)$/i;
const ACCEPTED_MIME_PREFIXES = [
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/webm",
  "audio/ogg",
];

async function probeAudioDurationMs(file: File): Promise<number> {
  if (typeof window === "undefined") return 3500;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return 3500;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const buf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    const ms = Math.round(decoded.duration * 1000);
    return Number.isFinite(ms) && ms > 0 ? ms : 3500;
  } catch {
    return 3500;
  } finally {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}

export function AudioFileDropzone({
  disabled = false,
  onAudioFileReady,
  onError,
}: AudioFileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  const processFile = async (file: File) => {
    if (disabled) return;
    const isSupportedType =
      ACCEPTED_AUDIO_RE.test(file.name) ||
      ACCEPTED_MIME_PREFIXES.some((prefix) =>
        file.type.toLowerCase().startsWith(prefix)
      );

    if (!isSupportedType) {
      onError?.(
        "Chỉ hỗ trợ file ghi âm .wav, .m4a, .mp4, .webm hoặc .ogg."
      );
      return;
    }
    if (file.size === 0) {
      onError?.("File ghi âm rỗng. Vui lòng chọn file khác.");
      return;
    }
    if (file.size > MAX_CLIENT_AUDIO_BYTES) {
      onError?.("File ghi âm vượt quá 2 MB. Vui lòng chọn đoạn ngắn 3–7 giây.");
      return;
    }

    setSelectedFileName(file.name);
    setDone(false);
    setProgress(0.35);

    const durationMs = await probeAudioDurationMs(file);
    setProgress(0.75);

    window.setTimeout(() => {
      setProgress(1);
      setDone(true);
      onAudioFileReady(file, durationMs);
    }, 180);
  };

  return (
    <div className="space-y-2.5">
      <div
        id="audio-file-dropzone"
        className="t-dropzone px-4 py-4 text-center"
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Kéo thả hoặc chọn file ghi âm để AI phân tích"
        data-drag-over={dragOver ? "" : undefined}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer?.files?.[0];
          if (file) {
            void processFile(file);
          }
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".wav,.m4a,.mp4,.webm,.ogg,audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) {
              void processFile(file);
            }
          }}
        />
        <span className="t-dropzone-icon mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200/80">
          <Upload className="h-4.5 w-4.5" />
        </span>
        <p className="text-xs font-semibold text-slate-800">
          {dragOver
            ? "Thả file ghi âm vào đây!"
            : "Kéo thả file ghi âm hoặc bấm để chọn"}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Hỗ trợ WAV, M4A, MP4, WebM, OGG · tối đa 2 MB
        </p>
      </div>

      {selectedFileName && (
        <div className="t-dropzone-files">
          <div
            className="t-dropzone-file"
            data-state="open"
            data-done={done ? "" : undefined}
          >
            <div className="t-dropzone-row">
              <FileAudio className="h-4 w-4 shrink-0 text-teal-700" />
              <div className="t-dropzone-meta">
                <span className="truncate text-xs font-semibold text-slate-800">
                  {selectedFileName}
                </span>
                <div className="t-dropzone-bar">
                  <i style={{ scale: `${progress} 1` }} />
                </div>
              </div>
              <div className="t-dropzone-status">
                <span className="t-dropzone-pct text-[10px] font-semibold tabular-nums text-slate-500">
                  {Math.round(progress * 100)}%
                </span>
                <span className="t-dropzone-check text-emerald-600">
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info";

export interface ToastState {
  message: string;
  variant: ToastVariant;
  id: number;
}

interface ToastBannerProps {
  toast: ToastState | null;
  onDismiss: () => void;
  autoHideMs?: number;
}

export function ToastBanner({
  toast,
  onDismiss,
  autoHideMs = 3200,
}: ToastBannerProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, autoHideMs);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss, autoHideMs]);

  const variantClass =
    toast?.variant === "error"
      ? "border-rose-200 bg-rose-950 text-rose-50"
      : toast?.variant === "info"
        ? "border-sky-200/40 bg-slate-900 text-sky-50"
        : "border-emerald-300/40 bg-emerald-950 text-emerald-50";

  const Icon =
    toast?.variant === "error"
      ? AlertTriangle
      : toast?.variant === "info"
        ? Info
        : CheckCircle2;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-lg"
      aria-live="polite"
      role="status"
    >
      <div
        className={`t-toast flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xl ${variantClass} ${
          toast ? "is-open" : ""
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 leading-snug">{toast?.message ?? ""}</span>
        {toast && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            className="shrink-0 rounded-full p-1 opacity-75 hover:bg-white/15 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

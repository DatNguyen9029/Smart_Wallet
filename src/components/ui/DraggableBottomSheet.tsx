"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

function emptySubscribe() {
  return () => {};
}

function getMountedSnapshot() {
  return true;
}

function getServerMountedSnapshot() {
  return false;
}

interface DraggableBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  ariaLabel?: string;
}

interface DragState {
  startY: number;
  startTime: number;
  deltaY: number;
  panelHeight: number;
}

export function DraggableBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  ariaLabel,
}: DraggableBottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getMountedSnapshot,
    getServerMountedSnapshot
  );

  useEffect(() => {
    if (!mounted) return undefined;
    if (open) {
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      panelRef.current?.focus({ preventScroll: true });
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }

    if (
      panelRef.current &&
      panelRef.current.contains(document.activeElement) &&
      prevFocusRef.current
    ) {
      prevFocusRef.current.focus();
    }
    return undefined;
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!open || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select")) return;

    const panel = panelRef.current;
    if (!panel) return;

    dragRef.current = {
      startY: e.clientY,
      startTime: performance.now(),
      deltaY: 0,
      panelHeight: panel.offsetHeight || 400,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Bỏ qua nếu trình duyệt không cho capture
    }
    panel.classList.add("is-dragging");
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const panel = panelRef.current;
    if (!drag || !panel) return;

    let d = e.clientY - drag.startY;
    if (d < 0) d *= 0.2;
    drag.deltaY = d;
    panel.style.translate = `0 ${d}px`;
  };

  const handleDragEnd = () => {
    const drag = dragRef.current;
    const panel = panelRef.current;
    if (!drag || !panel) return;
    dragRef.current = null;

    const velocity = drag.deltaY / Math.max(1, performance.now() - drag.startTime);
    const thresholdPct =
      parseFloat(
        sheetRef.current
          ? getComputedStyle(sheetRef.current).getPropertyValue("--sheet-threshold")
          : "30"
      ) || 30;
    const shouldClose =
      drag.deltaY > (drag.panelHeight * thresholdPct) / 100 || velocity > 0.6;

    panel.classList.remove("is-dragging");
    panel.style.translate = "";

    if (shouldClose) {
      onClose();
    }
  };

  if (!mounted) return null;

  return createPortal(
    <div
      ref={sheetRef}
      className="t-sheet"
      data-state={open ? "open" : "closed"}
      data-side="bottom"
      aria-hidden={!open}
    >
      <div className="t-sheet-overlay" onClick={onClose} />
      <div
        ref={panelRef}
        className="t-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        tabIndex={-1}
      >
        <div
          className="t-sheet-drag-zone shrink-0 border-b border-slate-100 px-5 pt-3 pb-3.5"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
        >
          <div className="t-sheet-handle mb-3" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">{title}</h2>
              {subtitle && (
                <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="t-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

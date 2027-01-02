"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

function emptySubscribe() {
  return () => {};
}

function getMountedSnapshot() {
  return true;
}

function getServerMountedSnapshot() {
  return false;
}

export interface PopoverRect {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  side: "bottom" | "top";
}

interface UseAnchoredPopoverOptions {
  minWidth?: number;
  preferredMaxHeight?: number;
  flipThreshold?: number;
  gap?: number;
  viewportPadding?: number;
  onAfterClose?: () => void;
}

function computePopoverRect(
  triggerEl: HTMLElement,
  options: Required<
    Pick<
      UseAnchoredPopoverOptions,
      "minWidth" | "preferredMaxHeight" | "flipThreshold" | "gap" | "viewportPadding"
    >
  >
): PopoverRect {
  const rect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = options.viewportPadding;
  const gap = options.gap;

  const width = Math.min(
    Math.max(rect.width, options.minWidth),
    Math.max(160, vw - pad * 2)
  );

  let left = rect.left;
  if (left + width > vw - pad) {
    left = Math.max(pad, rect.right - width);
  }
  if (left < pad) {
    left = pad;
  }

  const spaceBelow = Math.max(0, vh - rect.bottom - gap - pad);
  const spaceAbove = Math.max(0, rect.top - gap - pad);
  const flipToTop = spaceBelow < options.flipThreshold && spaceAbove > spaceBelow;

  if (flipToTop) {
    const maxHeight = Math.min(options.preferredMaxHeight, Math.max(120, spaceAbove));
    return {
      bottom: vh - rect.top + gap,
      left,
      width,
      maxHeight,
      side: "top",
    };
  }

  const maxHeight = Math.min(options.preferredMaxHeight, Math.max(120, spaceBelow));
  return {
    top: rect.bottom + gap,
    left,
    width,
    maxHeight,
    side: "bottom",
  };
}

export function useAnchoredPopover({
  minWidth = 220,
  preferredMaxHeight = 340,
  flipThreshold = 210,
  gap = 6,
  viewportPadding = 12,
  onAfterClose,
}: UseAnchoredPopoverOptions = {}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<PopoverRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getMountedSnapshot,
    getServerMountedSnapshot
  );

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return null;
    const next = computePopoverRect(el, {
      minWidth,
      preferredMaxHeight,
      flipThreshold,
      gap,
      viewportPadding,
    });
    setRect(next);
    return next;
  }, [flipThreshold, gap, minWidth, preferredMaxHeight, viewportPadding]);

  const openPopover = useCallback(() => {
    measure();
    setOpen(true);
  }, [measure]);

  const closePopover = useCallback(
    (restoreFocus = false) => {
      setOpen(false);
      onAfterClose?.();
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    },
    [onAfterClose]
  );

  const togglePopover = useCallback(() => {
    if (open) {
      closePopover(false);
    } else {
      openPopover();
    }
  }, [closePopover, open, openPopover]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closePopover(false);
    };

    // Dùng capture phase để Escape chỉ đóng popover hiện tại, không đóng nhầm BottomSheet phía dưới
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closePopover(true);
      }
    };

    const handleReposition = () => {
      measure();
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [closePopover, measure, open]);

  return {
    mounted,
    open,
    rect,
    triggerRef,
    panelRef,
    openPopover,
    closePopover,
    togglePopover,
  };
}

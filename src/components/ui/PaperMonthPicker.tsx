"use client";

import { useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";
import {
  formatMonthIso,
  formatMonthTriggerLabel,
  getVnCurrentMonthIso,
  isMonthOutOfBounds,
  parseMonthIso,
  shiftMonthIso,
} from "@/lib/format/calendar";

const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

interface PaperMonthPickerProps {
  value: string;
  onChange: (monthIso: string) => void;
  ariaLabel: string;
  id?: string;
  currentMonthIso?: string;
  minMonth?: string;
  maxMonth?: string;
  compact?: boolean;
  size?: "sm" | "md";
  highlightWhenNotCurrent?: boolean;
  zIndex?: number;
  className?: string;
}

export function PaperMonthPicker({
  value,
  onChange,
  ariaLabel,
  id,
  currentMonthIso,
  minMonth,
  maxMonth,
  compact = false,
  size = "sm",
  highlightWhenNotCurrent = false,
  zIndex = 70,
  className = "",
}: PaperMonthPickerProps) {
  const dialogId = useId();
  const todayMonth = useMemo(
    () => currentMonthIso ?? getVnCurrentMonthIso(),
    [currentMonthIso]
  );
  const prevMonth = useMemo(() => shiftMonthIso(todayMonth, -1), [todayMonth]);
  const parsedValue = useMemo(() => parseMonthIso(value), [value]);
  const parsedToday = useMemo(() => parseMonthIso(todayMonth), [todayMonth]);

  const [viewYear, setViewYear] = useState(
    () => parsedValue?.year ?? parsedToday?.year ?? 2026
  );

  const {
    mounted,
    open,
    rect,
    triggerRef,
    panelRef,
    openPopover,
    closePopover,
    togglePopover,
  } = useAnchoredPopover({
    minWidth: 268,
    preferredMaxHeight: 310,
    flipThreshold: 270,
  });

  const handleToggle = () => {
    if (!open) {
      setViewYear(parsedValue?.year ?? parsedToday?.year ?? 2026);
    }
    togglePopover();
  };

  const handleSelectMonth = (monthIso: string) => {
    if (isMonthOutOfBounds(monthIso, minMonth, maxMonth)) return;
    onChange(monthIso);
    closePopover(true);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
      e.preventDefault();
      setViewYear(parsedValue?.year ?? parsedToday?.year ?? 2026);
      openPopover();
    }
  };

  const minYear = minMonth ? parseMonthIso(minMonth)?.year : undefined;
  const maxYear = maxMonth ? parseMonthIso(maxMonth)?.year : undefined;
  const canGoPrevYear = minYear === undefined || viewYear > minYear;
  const canGoNextYear = maxYear === undefined || viewYear < maxYear;

  const isHighlighted =
    highlightWhenNotCurrent && Boolean(value) && value !== todayMonth;
  const sizeClass =
    size === "md"
      ? "min-h-[42px] px-3 py-2 text-sm"
      : "min-h-[38px] px-2.5 py-1.5 text-xs";

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? dialogId : undefined}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
        className={`field-paper t-press flex items-center justify-between gap-1.5 text-left transition ${sizeClass} ${
          isHighlighted
            ? "border-moss/65 bg-teal-50/55 font-semibold text-moss-deep"
            : "font-medium text-ink hover:border-slate-400/70"
        } ${open ? "border-moss ring-[3px] ring-moss/15" : ""} ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <Calendar
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 ${
              isHighlighted || open ? "text-moss" : "text-moss/80"
            }`}
          />
          <span className="truncate tabular-nums">
            {formatMonthTriggerLabel(value, compact)}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-ink-soft transition-transform duration-150 ${
            open ? "rotate-180 text-moss" : ""
          }`}
        />
      </button>

      {mounted &&
        open &&
        rect &&
        createPortal(
          <div
            ref={panelRef}
            id={dialogId}
            role="dialog"
            aria-label={ariaLabel}
            data-side={rect.side}
            style={{
              position: "fixed",
              top: rect.top,
              bottom: rect.bottom,
              left: rect.left,
              width: rect.width,
              maxHeight: rect.maxHeight,
              zIndex,
            }}
            className="t-popover-panel t-popover-scroll overflow-y-auto p-3"
          >
            {/* Year navigation */}
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Năm trước"
                disabled={!canGoPrevYear}
                onClick={() => setViewYear((y) => y - 1)}
                className="t-press flex h-8 w-8 items-center justify-center rounded-lg border border-line/80 bg-card text-ink-soft hover:bg-paper-deep hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-display text-base font-semibold tabular-nums text-ink">
                Năm {viewYear}
              </span>
              <button
                type="button"
                aria-label="Năm sau"
                disabled={!canGoNextYear}
                onClick={() => setViewYear((y) => y + 1)}
                className="t-press flex h-8 w-8 items-center justify-center rounded-lg border border-line/80 bg-card text-ink-soft hover:bg-paper-deep hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* 3x4 month grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {MONTH_NUMBERS.map((m) => {
                const iso = formatMonthIso(viewYear, m);
                const selected = iso === value;
                const isCurrent = iso === todayMonth;
                const disabled = isMonthOutOfBounds(iso, minMonth, maxMonth);

                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => handleSelectMonth(iso)}
                    className={`t-press relative flex h-9 items-center justify-center rounded-xl text-xs tabular-nums transition ${
                      selected
                        ? "bg-moss font-semibold text-paper shadow-xs"
                        : isCurrent
                          ? "border border-moss/45 bg-teal-50/70 font-semibold text-moss-deep hover:bg-teal-100/80"
                          : disabled
                            ? "cursor-not-allowed text-ink-soft/35"
                            : "font-medium text-ink hover:bg-paper-deep/75"
                    }`}
                  >
                    <span>Thg {m}</span>
                    {isCurrent && !selected && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 h-1 w-1 rounded-full bg-moss"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick jumps */}
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
              <button
                type="button"
                disabled={isMonthOutOfBounds(prevMonth, minMonth, maxMonth)}
                onClick={() => handleSelectMonth(prevMonth)}
                className={`t-press flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  value === prevMonth
                    ? "border-moss/50 bg-teal-50 text-moss-deep"
                    : "border-line/80 bg-paper/60 text-ink-soft hover:bg-paper-deep hover:text-ink"
                }`}
              >
                Tháng trước
              </button>
              <button
                type="button"
                disabled={isMonthOutOfBounds(todayMonth, minMonth, maxMonth)}
                onClick={() => handleSelectMonth(todayMonth)}
                className={`t-press flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  value === todayMonth
                    ? "border-moss/50 bg-teal-50 text-moss-deep"
                    : "border-moss/35 bg-card text-moss hover:bg-teal-50/70"
                }`}
              >
                Tháng này
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

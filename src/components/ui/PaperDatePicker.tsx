"use client";

import { useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";
import {
  buildMonthCalendarGrid,
  formatMonthHeading,
  getVnTodayIso,
  isDateOutOfBounds,
  parseDateIso,
  shiftDateIso,
} from "@/lib/format/calendar";
import { formatVnDateWithWeekday } from "@/lib/format/date";

const WEEKDAY_HEADERS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

interface PaperDatePickerProps {
  value: string;
  onChange: (dateIso: string) => void;
  ariaLabel: string;
  id?: string;
  placeholder?: string;
  todayIso?: string;
  min?: string;
  max?: string;
  allowClear?: boolean;
  shortLabel?: boolean;
  size?: "sm" | "md";
  zIndex?: number;
  className?: string;
}

export function PaperDatePicker({
  value,
  onChange,
  ariaLabel,
  id,
  placeholder = "Chọn ngày...",
  todayIso,
  min,
  max,
  allowClear = false,
  shortLabel = false,
  size = "md",
  zIndex = 70,
  className = "",
}: PaperDatePickerProps) {
  const dialogId = useId();
  const today = useMemo(() => todayIso ?? getVnTodayIso(), [todayIso]);
  const yesterday = useMemo(() => shiftDateIso(today, -1), [today]);

  const initialParts = useMemo(
    () => parseDateIso(value) ?? parseDateIso(today) ?? { year: 2026, month: 1, day: 1 },
    [today, value]
  );

  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [mode, setMode] = useState<"days" | "months">("days");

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
    minWidth: 292,
    preferredMaxHeight: 390,
    flipThreshold: 335,
    onAfterClose: () => setMode("days"),
  });

  const syncViewToValue = () => {
    const anchor = parseDateIso(value) ?? parseDateIso(today);
    if (anchor) {
      setViewYear(anchor.year);
      setViewMonth(anchor.month);
    }
    setMode("days");
  };

  const handleToggle = () => {
    if (!open) {
      syncViewToValue();
    }
    togglePopover();
  };

  const handleSelectDate = (iso: string) => {
    if (isDateOutOfBounds(iso, min, max)) return;
    onChange(iso);
    closePopover(true);
  };

  const handleClear = () => {
    onChange("");
    closePopover(false);
  };

  const handlePrevMonth = () => {
    if (mode === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (mode === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
      e.preventDefault();
      syncViewToValue();
      openPopover();
    }
  };

  const cells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth),
    [viewMonth, viewYear]
  );

  const todayDisabled = isDateOutOfBounds(today, min, max);
  const yesterdayDisabled = isDateOutOfBounds(yesterday, min, max);
  const hasValue = Boolean(value && parseDateIso(value));
  const formattedLabel = hasValue
    ? formatVnDateWithWeekday(value, { short: shortLabel })
    : placeholder;

  const sizeClass =
    size === "sm"
      ? "min-h-[38px] px-2.5 py-1.5 text-xs"
      : "min-h-[42px] px-3 py-2 text-sm";

  return (
    <>
      <div className={`relative flex items-center ${className}`}>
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
          className={`field-paper t-press flex items-center justify-between gap-2 text-left transition ${sizeClass} ${
            allowClear && hasValue ? "pr-8" : ""
          } ${
            hasValue
              ? "font-medium text-ink hover:border-slate-400/70"
              : "font-normal text-ink-soft hover:border-slate-400/70"
          } ${open ? "border-moss ring-[3px] ring-moss/15" : ""}`}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <CalendarDays
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 ${
                hasValue || open ? "text-moss" : "text-ink-soft"
              }`}
            />
            <span className="truncate tabular-nums">{formattedLabel}</span>
          </span>
          {!(allowClear && hasValue) && (
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 shrink-0 text-ink-soft transition-transform duration-150 ${
                open ? "rotate-180 text-moss" : ""
              }`}
            />
          )}
        </button>

        {allowClear && hasValue && (
          <button
            type="button"
            aria-label={`Xóa ${ariaLabel.toLowerCase()}`}
            onClick={handleClear}
            className="t-press absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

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
            {/* Almanac header */}
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label={mode === "months" ? "Năm trước" : "Tháng trước"}
                onClick={handlePrevMonth}
                className="t-press flex h-8 w-8 items-center justify-center rounded-lg border border-line/80 bg-card text-ink-soft hover:bg-paper-deep hover:text-ink"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setMode((prev) => (prev === "days" ? "months" : "days"))
                }
                className="t-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-center transition hover:bg-paper-deep/70"
              >
                <span className="font-display text-base font-semibold tabular-nums text-ink">
                  {mode === "months"
                    ? `Năm ${viewYear}`
                    : formatMonthHeading(viewYear, viewMonth)}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 text-ink-soft transition-transform duration-150 ${
                    mode === "months" ? "rotate-180 text-moss" : ""
                  }`}
                />
              </button>

              <button
                type="button"
                aria-label={mode === "months" ? "Năm sau" : "Tháng sau"}
                onClick={handleNextMonth}
                className="t-press flex h-8 w-8 items-center justify-center rounded-lg border border-line/80 bg-card text-ink-soft hover:bg-paper-deep hover:text-ink"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {mode === "months" ? (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {MONTH_NUMBERS.map((m) => {
                  const isCurrentView = m === viewMonth;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setViewMonth(m);
                        setMode("days");
                      }}
                      className={`t-press flex h-9 items-center justify-center rounded-xl text-xs tabular-nums transition ${
                        isCurrentView
                          ? "bg-moss font-semibold text-paper shadow-xs"
                          : "font-medium text-ink hover:bg-paper-deep/75"
                      }`}
                    >
                      Thg {m}
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                {/* Monday-first weekday labels */}
                <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold">
                  {WEEKDAY_HEADERS.map((label, idx) => (
                    <span
                      key={label}
                      className={`py-1 ${
                        idx === 6 ? "text-rose-700/85" : "text-ink-soft"
                      }`}
                    >
                      {label}
                    </span>
                  ))}
                </div>

                {/* Day grid */}
                <div className="grid grid-cols-7 gap-0.5">
                  {cells.map((cell) => {
                    const selected = cell.iso === value;
                    const isToday = cell.iso === today;
                    const disabled = isDateOutOfBounds(cell.iso, min, max);

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={disabled}
                        aria-label={formatVnDateWithWeekday(cell.iso)}
                        aria-pressed={selected}
                        onClick={() => handleSelectDate(cell.iso)}
                        className={`t-press relative flex h-9 items-center justify-center rounded-xl text-[13px] tabular-nums transition ${
                          selected
                            ? "bg-moss font-semibold text-paper shadow-xs"
                            : disabled
                              ? "cursor-not-allowed text-ink-soft/25"
                              : isToday
                                ? "border border-moss/50 bg-teal-50/70 font-semibold text-moss-deep hover:bg-teal-100/80"
                                : !cell.inCurrentMonth
                                  ? "text-ink-soft/45 hover:bg-paper-deep/50 hover:text-ink-soft"
                                  : cell.isSunday
                                    ? "font-medium text-rose-700 hover:bg-rose-50/75"
                                    : "font-medium text-ink hover:bg-paper-deep/75"
                        }`}
                      >
                        <span>{cell.day}</span>
                        {isToday && !selected && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1 h-1 w-1 rounded-full bg-moss"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Quick shortcuts */}
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-line/70 pt-2.5">
              <button
                type="button"
                disabled={yesterdayDisabled}
                onClick={() => handleSelectDate(yesterday)}
                className={`t-press flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  value === yesterday
                    ? "border-moss/50 bg-teal-50 text-moss-deep"
                    : "border-line/80 bg-paper/60 text-ink-soft hover:bg-paper-deep hover:text-ink"
                }`}
              >
                Hôm qua
              </button>
              <button
                type="button"
                disabled={todayDisabled}
                onClick={() => handleSelectDate(today)}
                className={`t-press flex-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  value === today
                    ? "border-moss/50 bg-teal-50 text-moss-deep"
                    : "border-moss/35 bg-card text-moss hover:bg-teal-50/70"
                }`}
              >
                Hôm nay
              </button>
              {allowClear && hasValue && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="t-press rounded-lg border border-line/80 px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
                >
                  Xóa
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

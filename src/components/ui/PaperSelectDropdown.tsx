"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";

export interface PaperSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  dotClass?: string;
}

interface PaperSelectDropdownProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly PaperSelectOption<T>[];
  ariaLabel: string;
  id?: string;
  defaultValue?: T;
  leadingIcon?: React.ReactNode;
  minPopoverWidth?: number;
  zIndex?: number;
  className?: string;
}

export function PaperSelectDropdown<T extends string = string>({
  value,
  onChange,
  options,
  ariaLabel,
  id,
  defaultValue,
  leadingIcon,
  minPopoverWidth = 236,
  zIndex = 70,
  className = "",
}: PaperSelectDropdownProps<T>) {
  const listboxId = useId();
  const [highlightedIndex, setHighlightedIndex] = useState(0);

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
    minWidth: minPopoverWidth,
    preferredMaxHeight: 280,
  });

  const selectedOption =
    options.find((opt) => opt.value === value) ?? options[0];
  const isFiltered =
    defaultValue !== undefined && value !== defaultValue;

  const handleOpenWithIndex = () => {
    const idx = Math.max(
      0,
      options.findIndex((opt) => opt.value === value)
    );
    setHighlightedIndex(idx);
    togglePopover();
  };

  const handleSelect = (nextValue: T) => {
    onChange(nextValue);
    closePopover(true);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        const idx = Math.max(
          0,
          options.findIndex((opt) => opt.value === value)
        );
        setHighlightedIndex(idx);
        openPopover();
        return;
      }
      setHighlightedIndex((prev) =>
        e.key === "ArrowDown"
          ? (prev + 1) % options.length
          : (prev - 1 + options.length) % options.length
      );
      return;
    }

    if (e.key === "Home" && open) {
      e.preventDefault();
      setHighlightedIndex(0);
      return;
    }

    if (e.key === "End" && open) {
      e.preventDefault();
      setHighlightedIndex(Math.max(0, options.length - 1));
      return;
    }

    if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      const chosen = options[highlightedIndex];
      if (chosen) handleSelect(chosen.value);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        onClick={handleOpenWithIndex}
        onKeyDown={handleTriggerKeyDown}
        className={`field-paper t-press flex min-h-[38px] items-center justify-between gap-1.5 px-2.5 py-1.5 text-left text-xs transition ${
          isFiltered
            ? "border-moss/65 bg-teal-50/55 font-semibold text-moss-deep"
            : "font-medium text-ink hover:border-slate-400/70"
        } ${open ? "border-moss ring-[3px] ring-moss/15" : ""} ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {leadingIcon ? (
            <span className="shrink-0 text-ink-soft" aria-hidden="true">
              {leadingIcon}
            </span>
          ) : selectedOption?.dotClass ? (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${selectedOption.dotClass}`}
              aria-hidden="true"
            />
          ) : null}
          <span className="truncate">{selectedOption?.label}</span>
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
            data-side={rect.side}
            style={{
              position: "fixed",
              top: rect.top,
              bottom: rect.bottom,
              left: rect.left,
              width: rect.width,
              zIndex,
            }}
            className="t-popover-panel overflow-hidden p-1.5"
          >
            <ul
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={{ maxHeight: rect.maxHeight }}
              className="t-popover-scroll space-y-0.5 overflow-y-auto"
            >
              {options.map((opt, idx) => {
                const selected = opt.value === value;
                const highlighted = idx === highlightedIndex;
                return (
                  <li key={opt.value} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-start justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                        selected
                          ? "bg-teal-50/90 text-moss-deep"
                          : highlighted
                            ? "bg-paper-deep/70 text-ink"
                            : "text-ink hover:bg-paper-deep/60"
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 items-start gap-2">
                        {opt.dotClass && (
                          <span
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${opt.dotClass}`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-[13px] leading-snug ${
                              selected ? "font-semibold" : "font-medium"
                            }`}
                          >
                            {opt.label}
                          </span>
                          {opt.description && (
                            <span className="mt-0.5 block text-[11px] leading-snug text-ink-soft">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>
                      {selected && (
                        <Check
                          aria-hidden="true"
                          className="mt-0.5 h-4 w-4 shrink-0 text-moss"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body
        )}
    </>
  );
}

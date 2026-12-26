"use client";

import { useRef } from "react";
import {
  evaluateVndThousandsExpression,
  formatVnd,
  formatVndThousandsExpressionInput,
  formatVndToThousands,
  hasVndOperator,
} from "@/lib/format/currency";

const OPS: Array<{ label: string; value: string; aria: string }> = [
  { label: "+", value: "+", aria: "Cộng" },
  { label: "−", value: "-", aria: "Trừ" },
  { label: "×", value: "*", aria: "Nhân" },
  { label: "÷", value: "/", aria: "Chia" },
];

interface VndAmountInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

export function VndAmountInput({
  id,
  value,
  onChange,
  placeholder = "Ví dụ: 45 hoặc 2 + 3 (= 5.000 VND)",
  required,
  className,
}: VndAmountInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const hasValue = value.trim().length > 0;
  const showExpr = hasVndOperator(value);
  const previewVnd = hasValue ? evaluateVndThousandsExpression(value) : null;

  const appendOperator = (op: string) => {
    const next = formatVndThousandsExpressionInput(`${value}${op}`);
    onChange(next);
    inputRef.current?.focus();
  };

  const commitResult = () => {
    if (!showExpr || previewVnd === null) return;
    onChange(formatVndToThousands(previewVnd));
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required={required}
          value={value}
          onChange={(e) =>
            onChange(formatVndThousandsExpressionInput(e.target.value))
          }
          onBlur={commitResult}
          onKeyDown={(e) => {
            if (e.key === "Enter" && showExpr && previewVnd !== null) {
              e.preventDefault();
              commitResult();
              return;
            }
            if (
              e.key.length === 1 &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.altKey &&
              !/[\d,+\-*/×÷\s]/.test(e.key)
            ) {
              e.preventDefault();
            }
          }}
          placeholder={placeholder}
          className={
            className ??
            "w-full rounded-xl border border-slate-300 bg-white py-2 pl-3.5 pr-22 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          }
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-teal-700">
          .000 VND
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {OPS.map((op) => (
            <button
              key={op.value}
              type="button"
              aria-label={op.aria}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => appendOperator(op.value)}
              className="t-press flex h-7 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-sm font-bold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
            >
              {op.label}
            </button>
          ))}
          <button
            type="button"
            aria-label="Tính kết quả"
            disabled={!showExpr || previewVnd === null}
            onMouseDown={(e) => e.preventDefault()}
            onClick={commitResult}
            className="t-press flex h-7 w-8 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-sm font-bold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            =
          </button>
        </div>

        {hasValue && (
          <span
            className={`text-xs font-semibold tabular-nums ${
              previewVnd !== null ? "text-teal-700" : "text-amber-700"
            }`}
          >
            {previewVnd !== null
              ? `= ${formatVnd(previewVnd)}`
              : "Hoàn tất phép tính (> 0)"}
          </span>
        )}
      </div>
    </div>
  );
}

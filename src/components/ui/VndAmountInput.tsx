"use client";

import { useRef } from "react";
import {
  evaluateVndExpression,
  formatVnd,
  formatVndExpressionInput,
  formatVndNumber,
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
  placeholder = "Ví dụ: 50.000 hoặc 35.000 + 15.000",
  required,
  className,
}: VndAmountInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const showExpr = hasVndOperator(value);
  const previewResult = showExpr ? evaluateVndExpression(value) : null;

  const appendOperator = (op: string) => {
    const next = formatVndExpressionInput(`${value}${op}`);
    onChange(next);
    inputRef.current?.focus();
  };

  const commitResult = () => {
    if (!showExpr || previewResult === null) return;
    onChange(formatVndNumber(previewResult));
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="text"
          autoComplete="off"
          required={required}
          value={value}
          onChange={(e) => onChange(formatVndExpressionInput(e.target.value))}
          onBlur={commitResult}
          onKeyDown={(e) => {
            if (e.key === "Enter" && showExpr && previewResult !== null) {
              e.preventDefault();
              commitResult();
            }
          }}
          placeholder={placeholder}
          className={
            className ??
            "w-full rounded-xl border border-slate-300 bg-white py-2 pl-3.5 pr-14 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          }
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
          VND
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
            disabled={!showExpr || previewResult === null}
            onMouseDown={(e) => e.preventDefault()}
            onClick={commitResult}
            className="t-press flex h-7 w-8 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-sm font-bold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            =
          </button>
        </div>

        {showExpr && (
          <span
            className={`text-xs font-semibold tabular-nums ${
              previewResult !== null ? "text-teal-700" : "text-amber-700"
            }`}
          >
            {previewResult !== null
              ? `= ${formatVnd(previewResult)}`
              : "Hoàn tất phép tính (> 0)"}
          </span>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import {
  evaluateVndExpression,
  formatVndExpressionInput,
  formatVndNumber,
  hasVndOperator,
} from "@/lib/format/currency";
import {
  appendVndDigit,
  appendVndOperator,
  appendVndZeros,
  backspaceVndInput,
  canAppendVndZeros,
  isVndAmountInputWithinLimit,
  MAX_VND_AMOUNT,
  type VndArithmeticOp,
} from "@/lib/format/amount-keypad";

const TOP_OPERATORS: Array<{
  label: string;
  value: VndArithmeticOp;
  aria: string;
}> = [
  { label: "÷", value: "/", aria: "Chia" },
  { label: "×", value: "*", aria: "Nhân" },
];

type PadVariant = "digit" | "utility" | "operator" | "primary";

const PAD_VARIANT_CLASS: Record<PadVariant, string> = {
  digit:
    "border-slate-200 bg-white text-slate-900 hover:bg-slate-50 active:bg-slate-100",
  utility:
    "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 active:bg-slate-300",
  operator:
    "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 active:bg-teal-200",
  primary:
    "border-teal-700 bg-teal-700 text-white shadow-xs hover:bg-teal-800 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400",
};

function PadKey({
  label,
  ariaLabel,
  variant = "digit",
  className = "",
  disabled,
  onClick,
}: {
  label: string;
  ariaLabel: string;
  variant?: PadVariant;
  className?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`t-press flex min-h-12 items-center justify-center rounded-xl border text-base font-bold tabular-nums select-none disabled:cursor-not-allowed disabled:opacity-40 ${PAD_VARIANT_CLASS[variant]} ${className}`}
    >
      {label}
    </button>
  );
}

interface VndAmountInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function VndAmountInput({
  id,
  value,
  onChange,
  placeholder = "0",
  required,
  className,
  ariaLabel,
}: VndAmountInputProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [keypadOpen, setKeypadOpen] = useState(false);

  const hasValue = value.trim().length > 0;
  const showExpr = hasVndOperator(value);
  const rawPreview = hasValue ? evaluateVndExpression(value) : null;
  const overMax = rawPreview !== null && rawPreview > MAX_VND_AMOUNT;
  const previewVnd =
    rawPreview !== null && rawPreview <= MAX_VND_AMOUNT ? rawPreview : null;
  const canCommit = showExpr && previewVnd !== null && !overMax;
  const canUseZeros = canAppendVndZeros(value);

  useEffect(() => {
    if (!keypadOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setKeypadOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [keypadOpen]);

  useEffect(() => {
    if (!keypadOpen) return;
    const frame = window.requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({ block: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [keypadOpen]);

  const applyKey = (compute: (current: string) => string) => {
    onChange(compute(value));
    inputRef.current?.focus();
  };

  const commitResult = () => {
    if (!canCommit || previewVnd === null) return;
    onChange(formatVndNumber(previewVnd));
    inputRef.current?.focus();
  };

  const handleClear = () => {
    onChange("");
    inputRef.current?.focus();
  };

  let hintText = "";
  let hintClass = "text-slate-500";
  if (overMax) {
    hintText = "Số tiền tối đa 1.000.000.000.000 đ";
    hintClass = "text-amber-700";
  } else if (showExpr && previewVnd !== null) {
    hintText = `= ${formatVndNumber(previewVnd)} đ`;
    hintClass = "text-teal-700";
  } else if (showExpr) {
    hintText = "Hoàn tất phép tính (> 0)";
    hintClass = "text-amber-700";
  }

  return (
    <div ref={rootRef} className={`space-y-1.5 ${className ?? ""}`}>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="none"
          autoComplete="off"
          aria-label={ariaLabel}
          required={required}
          value={value}
          onFocus={() => setKeypadOpen(true)}
          onClick={() => setKeypadOpen(true)}
          onChange={(e) => {
            const next = formatVndExpressionInput(e.target.value);
            if (!isVndAmountInputWithinLimit(next)) return;
            onChange(next);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && showExpr && canCommit) {
              e.preventDefault();
              commitResult();
              return;
            }
            if (
              e.key.length === 1 &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.altKey &&
              !/[\d+\-*/×÷]/.test(e.key)
            ) {
              e.preventDefault();
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-2xl border border-slate-300 bg-white py-3 pl-4 pr-10 text-right text-2xl font-extrabold tracking-tight tabular-nums text-slate-900 outline-none placeholder:font-semibold placeholder:text-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base font-bold text-teal-700">
          đ
        </span>
      </div>

      <p
        aria-live="polite"
        className={`min-h-4 text-right text-xs font-semibold tabular-nums ${hintClass}`}
      >
        {hintText}
      </p>

      {keypadOpen && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 shadow-xs">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
            <span className="text-[11px] font-semibold text-slate-500">
              Bàn phím số
            </span>
            <button
              type="button"
              onClick={() => setKeypadOpen(false)}
              className="t-press rounded-lg px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
            >
              Xong
            </button>
          </div>

          <div
            role="group"
            aria-label="Bàn phím nhập số tiền"
            className="grid grid-cols-4 gap-1.5"
          >
            <PadKey
              label="AC"
              ariaLabel="Xóa toàn bộ"
              variant="utility"
              className="text-sm"
              disabled={!hasValue}
              onClick={handleClear}
            />
            <PadKey
              label="⌫"
              ariaLabel="Xóa một ký tự"
              variant="utility"
              className="text-lg"
              disabled={!hasValue}
              onClick={() => applyKey(backspaceVndInput)}
            />
            {TOP_OPERATORS.map((op) => (
              <PadKey
                key={op.value}
                label={op.label}
                ariaLabel={op.aria}
                variant="operator"
                disabled={!hasValue}
                onClick={() => applyKey((current) => appendVndOperator(current, op.value))}
              />
            ))}

            {["7", "8", "9"].map((digit) => (
              <PadKey
                key={digit}
                label={digit}
                ariaLabel={digit}
                onClick={() => applyKey((current) => appendVndDigit(current, digit))}
              />
            ))}
            <PadKey
              label="−"
              ariaLabel="Trừ"
              variant="operator"
              disabled={!hasValue}
              onClick={() => applyKey((current) => appendVndOperator(current, "-"))}
            />

            {["4", "5", "6"].map((digit) => (
              <PadKey
                key={digit}
                label={digit}
                ariaLabel={digit}
                onClick={() => applyKey((current) => appendVndDigit(current, digit))}
              />
            ))}
            <PadKey
              label="+"
              ariaLabel="Cộng"
              variant="operator"
              disabled={!hasValue}
              onClick={() => applyKey((current) => appendVndOperator(current, "+"))}
            />

            {["1", "2", "3"].map((digit) => (
              <PadKey
                key={digit}
                label={digit}
                ariaLabel={digit}
                onClick={() => applyKey((current) => appendVndDigit(current, digit))}
              />
            ))}
            <PadKey
              label="="
              ariaLabel="Tính kết quả"
              variant="primary"
              className="row-span-2 text-xl"
              disabled={!canCommit}
              onClick={commitResult}
            />

            <PadKey
              label="+000"
              ariaLabel="Thêm ba số 0"
              variant="operator"
              className="text-sm"
              disabled={!canUseZeros}
              onClick={() => applyKey(appendVndZeros)}
            />
            <PadKey
              label="0"
              ariaLabel="0"
              className="col-span-2"
              onClick={() => applyKey((current) => appendVndDigit(current, "0"))}
            />
          </div>
        </div>
      )}
    </div>
  );
}

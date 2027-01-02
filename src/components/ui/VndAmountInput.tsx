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
    "border-line bg-card text-ink hover:bg-paper-deep active:bg-line/60",
  utility:
    "border-line bg-paper-deep text-ink-soft hover:bg-line/60 active:bg-line/80",
  operator:
    "border-moss/25 bg-teal-50 text-moss hover:bg-teal-100 active:bg-teal-200",
  primary:
    "border-moss bg-moss text-paper shadow-xs hover:bg-moss-deep disabled:border-line disabled:bg-paper-deep disabled:text-ink-soft",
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
  quickAmounts?: readonly number[];
}

function formatQuickChipLabel(amountVnd: number): string {
  if (amountVnd >= 1_000_000 && amountVnd % 1_000_000 === 0) {
    return `${amountVnd / 1_000_000}tr`;
  }
  if (amountVnd >= 1_000 && amountVnd % 1_000 === 0) {
    return `${amountVnd / 1_000}k`;
  }
  return `${formatVndNumber(amountVnd)}đ`;
}

export function VndAmountInput({
  id,
  value,
  onChange,
  placeholder = "0",
  required,
  className,
  ariaLabel,
  quickAmounts,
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
  let hintClass = "text-ink-soft";
  if (overMax) {
    hintText = "Số tiền tối đa 1.000.000.000.000 đ";
    hintClass = "text-amber-700";
  } else if (showExpr && previewVnd !== null) {
    hintText = `= ${formatVndNumber(previewVnd)} đ`;
    hintClass = "text-moss";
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
          className="w-full rounded-2xl border border-line bg-card py-3 pr-10 pl-4 text-right text-2xl font-extrabold tracking-tight tabular-nums text-ink outline-none placeholder:font-semibold placeholder:text-ink-soft/50 focus:border-moss focus:ring-2 focus:ring-moss/20"
        />
        <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-base font-bold text-moss">
          đ
        </span>
      </div>

      {quickAmounts && quickAmounts.length > 0 && (
        <div
          role="group"
          aria-label="Gợi ý số tiền nhanh"
          className="flex flex-wrap gap-1.5 pt-0.5"
        >
          {quickAmounts.map((amt) => {
            const selected = !showExpr && previewVnd === amt;
            return (
              <button
                key={amt}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(formatVndNumber(amt));
                  setKeypadOpen(false);
                }}
                className={`t-press rounded-full border px-3 py-1 text-xs font-bold tabular-nums transition ${
                  selected
                    ? "border-moss bg-moss text-paper"
                    : "border-line bg-paper text-ink hover:border-moss/50 hover:bg-teal-50"
                }`}
              >
                {formatQuickChipLabel(amt)}
              </button>
            );
          })}
        </div>
      )}

      <p
        aria-live="polite"
        className={`min-h-4 text-right text-xs font-semibold tabular-nums ${hintClass}`}
      >
        {hintText}
      </p>

      {keypadOpen && (
        <div className="rounded-2xl border border-line bg-paper-deep/50 p-2 shadow-xs">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
            <span className="text-[11px] font-semibold text-ink-soft">
              Bàn phím số
            </span>
            <button
              type="button"
              onClick={() => setKeypadOpen(false)}
              className="t-press rounded-lg px-2 py-0.5 text-[11px] font-semibold text-moss hover:bg-teal-50"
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

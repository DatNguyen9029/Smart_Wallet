import {
  evaluateVndExpression,
  formatVndExpressionInput,
  formatVndNumber,
} from "@/lib/format/currency";

export const MAX_VND_AMOUNT = 1_000_000_000_000;

export type VndArithmeticOp = "+" | "-" | "*" | "/";

function isOperatorToken(token: string): boolean {
  return token === "+" || token === "-" || token === "*" || token === "/";
}

function getTokens(value: string): string[] {
  const formatted = formatVndExpressionInput(value);
  return formatted ? formatted.split(" ") : [];
}

function getLastOperandDigits(value: string): string | null {
  const tokens = getTokens(value);
  if (tokens.length === 0) return null;
  const last = tokens[tokens.length - 1];
  if (isOperatorToken(last)) return null;
  return last.replace(/\./g, "");
}

export function isVndAmountInputWithinLimit(value: string): boolean {
  const tokens = getTokens(value);
  return tokens.every((token) => {
    if (isOperatorToken(token)) return true;
    const digits = token.replace(/\./g, "");
    if (!digits) return true;
    const numeric = Number(digits);
    return Number.isSafeInteger(numeric) && numeric <= MAX_VND_AMOUNT;
  });
}

export function appendVndDigit(value: string, digit: string): string {
  if (!/^\d$/.test(digit)) return formatVndExpressionInput(value);

  const tokens = getTokens(value);
  const last = tokens[tokens.length - 1];
  if (!last || isOperatorToken(last)) {
    const base = tokens.join(" ");
    return formatVndExpressionInput(base ? `${base} ${digit}` : digit);
  }

  const digits = `${last.replace(/\./g, "")}${digit}`.replace(
    /^0+(?=\d)/,
    ""
  );
  const numeric = Number(digits);
  if (!Number.isSafeInteger(numeric) || numeric > MAX_VND_AMOUNT) {
    return formatVndExpressionInput(value);
  }

  tokens[tokens.length - 1] = digits;
  return formatVndExpressionInput(tokens.join(" "));
}

export function appendVndOperator(
  value: string,
  operator: VndArithmeticOp
): string {
  const formatted = formatVndExpressionInput(value);
  if (!formatted) return "";
  return formatVndExpressionInput(`${formatted} ${operator}`);
}

export function canAppendVndZeros(value: string): boolean {
  const digits = getLastOperandDigits(value);
  if (!digits || digits === "0") return false;
  const next = Number(`${digits}000`);
  return Number.isSafeInteger(next) && next <= MAX_VND_AMOUNT;
}

export function appendVndZeros(value: string): string {
  const formatted = formatVndExpressionInput(value);
  if (!formatted || !canAppendVndZeros(formatted)) return formatted;
  return formatVndExpressionInput(`${formatted}000`);
}

export function backspaceVndInput(value: string): string {
  const tokens = getTokens(value);
  if (tokens.length === 0) return "";

  const last = tokens[tokens.length - 1];
  if (isOperatorToken(last)) {
    tokens.pop();
    return formatVndExpressionInput(tokens.join(" "));
  }

  const digits = last.replace(/\./g, "");
  const nextDigits = digits.slice(0, -1);
  if (nextDigits) {
    tokens[tokens.length - 1] = nextDigits;
  } else {
    tokens.pop();
  }
  return formatVndExpressionInput(tokens.join(" "));
}

export function evaluateVndAmountInput(value: string): number | null {
  const amount = evaluateVndExpression(value);
  if (amount === null || amount > MAX_VND_AMOUNT) return null;
  return amount;
}

export function commitVndExpression(value: string): string | null {
  const amount = evaluateVndAmountInput(value);
  if (amount === null) return null;
  return formatVndNumber(amount);
}

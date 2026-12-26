/**
 * Định dạng và phân tích số tiền VND độc lập với locale trình duyệt/thiết bị.
 * Luôn dùng dấu chấm (.) phân cách phần ngàn và hậu tố "VND" viết hoa.
 * Hỗ trợ thêm phép tính số học an toàn (+, -, *, /) trên ô nhập tiền (không dùng eval).
 */

type ArithmeticOp = "+" | "-" | "*" | "/";

function normalizeOperators(raw: string): string {
  return raw.replace(/×/g, "*").replace(/÷/g, "/").replace(/\u2212/g, "-");
}

function formatDigitsWithDots(rawDigits: string): string {
  const digits = rawDigits.replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatVndNumber(
  value: number | string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return "";

  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    const rounded = Math.trunc(value);
    const sign = rounded < 0 ? "-" : "";
    const digits = String(Math.abs(rounded));
    return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
  }

  const trimmed = value.trim();
  if (!trimmed) return "";
  const negative = trimmed.startsWith("-");
  const digits = trimmed.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return `${negative ? "-" : ""}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function formatVndInput(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  if (digits === "0") return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function hasVndOperator(raw: string): boolean {
  return /[+\-*/]/.test(normalizeOperators(raw));
}

/**
 * Định dạng biểu thức số tiền cho ô nhập: giữ chữ số + toán tử (+ - * /),
 * tự bỏ ký tự lạ, không cho toán tử ở đầu hoặc 2 toán tử liên tiếp,
 * và định dạng dấu chấm phần ngàn cho từng toán hạng.
 */
export function formatVndExpressionInput(raw: string): string {
  const normalized = normalizeOperators(raw).replace(/[^\d+\-*/]/g, "");
  if (!normalized) return "";

  if (!/[+\-*/]/.test(normalized)) {
    return formatVndInput(normalized);
  }

  const parts: string[] = [];
  let numBuf = "";

  for (const ch of normalized) {
    if (ch >= "0" && ch <= "9") {
      numBuf += ch;
    } else {
      if (numBuf) {
        parts.push(formatDigitsWithDots(numBuf));
        numBuf = "";
      }
      if (parts.length === 0) {
        // Không cho toán tử đứng đầu biểu thức
        continue;
      }
      const last = parts[parts.length - 1];
      if (last === "+" || last === "-" || last === "*" || last === "/") {
        // Thay toán tử trước nếu người dùng bấm liên tiếp
        parts[parts.length - 1] = ch;
      } else {
        parts.push(ch);
      }
    }
  }

  if (numBuf) {
    parts.push(formatDigitsWithDots(numBuf));
  }

  return parts.join(" ");
}

/**
 * Đánh giá an toàn biểu thức số học +, -, *, / (ưu tiên * và / trước + và -).
 * Tuyệt đối không dùng eval / Function. Trả về số nguyên VND dương hoặc null.
 */
export function evaluateVndExpression(raw: string): number | null {
  const cleaned = normalizeOperators(raw).replace(/[.\s]/g, "");
  if (!cleaned) return null;
  if (!/^(\d+)([+\-*/]\d+)*$/.test(cleaned)) return null;

  const tokens = cleaned.match(/\d+|[+\-*/]/g);
  if (!tokens || tokens.length === 0) return null;

  // Bước 1: xử lý * và / từ trái sang phải
  const addSubValues: number[] = [];
  const addSubOps: Array<"+" | "-"> = [];

  let current = Number.parseInt(tokens[0], 10);
  if (!Number.isFinite(current)) return null;

  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i] as ArithmeticOp;
    const rhs = Number.parseInt(tokens[i + 1], 10);
    if (!Number.isFinite(rhs)) return null;

    if (op === "*") {
      current = current * rhs;
    } else if (op === "/") {
      if (rhs === 0) return null;
      current = current / rhs;
    } else {
      addSubValues.push(current);
      addSubOps.push(op);
      current = rhs;
    }
  }
  addSubValues.push(current);

  // Bước 2: xử lý + và - từ trái sang phải
  let total = addSubValues[0];
  for (let i = 0; i < addSubOps.length; i += 1) {
    const rhs = addSubValues[i + 1];
    total = addSubOps[i] === "+" ? total + rhs : total - rhs;
  }

  if (!Number.isFinite(total)) return null;
  const rounded = Math.round(total);
  if (!Number.isSafeInteger(rounded) || rounded <= 0) return null;
  return rounded;
}

export function formatVnd(value: number): string {
  const formatted = formatVndNumber(value);
  return formatted ? `${formatted} VND` : "0 VND";
}

export function parseVndInput(raw: string): number | null {
  if (hasVndOperator(raw)) {
    return evaluateVndExpression(raw);
  }
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

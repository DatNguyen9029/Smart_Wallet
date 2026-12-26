/**
 * Định dạng và phân tích số tiền VND độc lập với locale trình duyệt/thiết bị.
 * Luôn dùng dấu chấm (.) phân cách phần ngàn và hậu tố "VND" viết hoa.
 */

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

export function formatVnd(value: number): string {
  const formatted = formatVndNumber(value);
  return formatted ? `${formatted} VND` : "0 VND";
}

export function parseVndInput(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

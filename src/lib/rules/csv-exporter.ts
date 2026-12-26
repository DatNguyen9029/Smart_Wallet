/**
 * Xuất CSV an toàn cho Excel tiếng Việt (D-14, TEST_PLAN.md §2.4):
 * - Chèn UTF-8 BOM (`\uFEFF` -> bytes EF BB BF).
 * - Chống CSV Formula Injection bằng tiền tố `'` cho ô bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r`.
 */

export const UTF8_BOM = "\uFEFF";

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

export interface CsvTransactionRow {
  transactionDate: string | null;
  dateStatus: "exact" | "unknown";
  transactionType: "expense" | "income";
  amountVnd: number;
  categoryName: string;
  inputSource: "voice_ai" | "text_ai" | "manual";
  note: string;
}

export function escapeCsvFormulaCell(value: string): string {
  if (!value) return value;
  const firstChar = value.charAt(0);
  if (FORMULA_PREFIXES.includes(firstChar)) {
    return `'${value}`;
  }
  return value;
}

export function formatCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  const safe = typeof value === "string" ? escapeCsvFormulaCell(raw) : raw;

  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildTransactionsCsv(rows: CsvTransactionRow[]): string {
  const header = [
    "Ngày",
    "Trạng thái ngày",
    "Loại",
    "Số tiền (VND)",
    "Danh mục",
    "Nguồn nhập",
    "Ghi chú",
  ]
    .map((h) => formatCsvCell(h))
    .join(",");

  const bodyLines = rows.map((row) => {
    const typeLabel = row.transactionType === "income" ? "Thu" : "Chi";
    const statusLabel =
      row.dateStatus === "exact" ? "Chính xác" : "Chưa xác định ngày";
    const sourceLabel =
      row.inputSource === "voice_ai"
        ? "Giọng nói AI"
        : row.inputSource === "text_ai"
          ? "Câu chữ AI"
          : "Nhập tay";

    return [
      formatCsvCell(row.transactionDate ?? ""),
      formatCsvCell(statusLabel),
      formatCsvCell(typeLabel),
      formatCsvCell(row.amountVnd),
      formatCsvCell(row.categoryName),
      formatCsvCell(sourceLabel),
      formatCsvCell(row.note),
    ].join(",");
  });

  return `${UTF8_BOM}${[header, ...bodyLines].join("\r\n")}\r\n`;
}

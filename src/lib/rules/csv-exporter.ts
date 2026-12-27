/**
 * Xuất CSV chỉnh chu chuẩn kế toán & an toàn cho Excel tiếng Việt (D-14, INV-02, INV-03, TEST_PLAN.md §2.4):
 * - Chèn UTF-8 BOM (`\uFEFF` -> 3 byte đầu EF BB BF). Không chèn `sep=,` trước BOM.
 * - Chống CSV Formula Injection bằng tiền tố `'` cho ô bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r`
 *   hoặc có khoảng trắng đầu dòng đứng trước `=`, `+`, `-`, `@`.
 * - Hỗ trợ 2 chế độ: `report` (metadata + tổng hợp nhanh tách biệt unknown + phân bổ danh mục + chi tiết 12 cột + tổng cộng tĩnh)
 *   và `raw` (bảng phẳng 12 cột phục vụ nhập lại Excel/Pandas).
 * - Tuyệt đối không chèn công thức Excel động (`=SUM(...)`).
 */

export const UTF8_BOM = "\uFEFF";

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];
const TRIMMED_FORMULA_PREFIXES = ["=", "+", "-", "@"];

const FULL_WEEKDAYS_VN = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
] as const;

export type CsvDelimiter = "," | ";";
export type CsvExportFormat = "report" | "raw";
export type CsvDateFormat = "vn" | "iso";

export interface CsvTransactionRow {
  transactionDate: string | null;
  dateStatus: "exact" | "unknown";
  transactionType: "expense" | "income";
  amountVnd: number;
  categoryName: string;
  inputSource: "voice_ai" | "text_ai" | "manual";
  categorySource?: string | null;
  note: string;
}

export interface CsvExportOptions {
  format?: CsvExportFormat;
  delimiter?: CsvDelimiter;
  periodLabel?: string;
  filterLabel?: string;
  exportedAtLabel?: string;
  dateFormat?: CsvDateFormat;
}

const INPUT_SOURCE_LABELS: Record<CsvTransactionRow["inputSource"], string> = {
  voice_ai: "Giọng nói AI",
  text_ai: "Câu chữ AI",
  manual: "Nhập tay",
};

const CATEGORY_SOURCE_LABELS: Record<string, string> = {
  merchant_mapping: "Quy tắc thương hiệu",
  keyword_mapping: "Quy tắc từ khóa",
  llm_suggestion: "Gợi ý AI",
  fallback_other: "Mặc định khác",
  user_override: "Người dùng chọn",
  manual: "Nhập tay",
};

export function escapeCsvFormulaCell(value: string): string {
  if (!value) return value;
  const firstChar = value.charAt(0);
  if (FORMULA_PREFIXES.includes(firstChar)) {
    return `'${value}`;
  }
  const trimmedStart = value.trimStart();
  if (
    trimmedStart.length > 0 &&
    TRIMMED_FORMULA_PREFIXES.includes(trimmedStart.charAt(0))
  ) {
    return `'${value}`;
  }
  return value;
}

export function formatCsvCell(
  value: string | number | null | undefined
): string {
  return formatCsvCellWithDelimiter(value, ",");
}

export function formatCsvCellWithDelimiter(
  value: string | number | null | undefined,
  delimiter: CsvDelimiter = ","
): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  const safe = typeof value === "string" ? escapeCsvFormulaCell(raw) : raw;

  if (
    safe.includes('"') ||
    safe.includes("\r") ||
    safe.includes("\n") ||
    safe.includes(delimiter)
  ) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function joinCsvRow(
  cells: Array<string | number | null | undefined>,
  delimiter: CsvDelimiter
): string {
  return cells
    .map((cell) => formatCsvCellWithDelimiter(cell, delimiter))
    .join(delimiter);
}

function formatDateAndWeekday(
  isoDate: string | null,
  dateFormat: CsvDateFormat
): { dateText: string; weekdayText: string } {
  if (!isoDate || !isoDate.trim()) {
    return { dateText: "", weekdayText: "" };
  }
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { dateText: isoDate, weekdayText: "" };
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const valid =
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day;

  const weekdayText = valid ? FULL_WEEKDAYS_VN[dt.getUTCDay()] : "";
  const dateText =
    dateFormat === "iso" ? `${match[1]}-${match[2]}-${match[3]}` : `${match[3]}/${match[2]}/${match[1]}`;

  return { dateText, weekdayText };
}

function getCategorySourceLabel(source?: string | null): string {
  if (!source) return "";
  return CATEGORY_SOURCE_LABELS[source] ?? source;
}

function toDetailRow(
  row: CsvTransactionRow,
  index: number,
  dateFormat: CsvDateFormat
): Array<string | number> {
  const { dateText, weekdayText } = formatDateAndWeekday(
    row.transactionDate,
    dateFormat
  );
  const typeLabel = row.transactionType === "income" ? "Thu" : "Chi";
  const statusLabel =
    row.dateStatus === "exact" ? "Chính xác" : "Chưa xác định ngày";
  const incomeCol = row.transactionType === "income" ? row.amountVnd : "";
  const expenseCol = row.transactionType === "expense" ? row.amountVnd : "";

  return [
    index + 1,
    dateText,
    weekdayText,
    statusLabel,
    typeLabel,
    row.categoryName,
    incomeCol,
    expenseCol,
    row.amountVnd,
    INPUT_SOURCE_LABELS[row.inputSource],
    getCategorySourceLabel(row.categorySource),
    row.note,
  ];
}

export function buildTransactionsCsv(
  rows: CsvTransactionRow[],
  options: CsvExportOptions = {}
): string {
  const format: CsvExportFormat = options.format ?? "report";
  const delimiter: CsvDelimiter = options.delimiter ?? ",";
  const dateFormat: CsvDateFormat = options.dateFormat ?? "vn";

  const detailHeader = [
    "STT",
    "Ngày",
    "Thứ",
    "Trạng thái ngày",
    "Loại",
    "Danh mục",
    "Thu (VND)",
    "Chi (VND)",
    "Số tiền (VND)",
    "Nguồn nhập",
    "Nguồn phân loại",
    "Ghi chú",
  ];

  const detailRows = rows.map((row, idx) =>
    joinCsvRow(toDetailRow(row, idx, dateFormat), delimiter)
  );

  if (format === "raw") {
    const lines = [joinCsvRow(detailHeader, delimiter), ...detailRows];
    return `${UTF8_BOM}${lines.join("\r\n")}\r\n`;
  }

  // Tính toán tổng hợp tĩnh (INV-02, INV-03, D-14 — không dùng công thức Excel)
  let exactCount = 0;
  let exactIncomeVnd = 0;
  let exactExpenseVnd = 0;
  let unknownCount = 0;
  let unknownIncomeVnd = 0;
  let unknownExpenseVnd = 0;

  const expenseByCategory = new Map<
    string,
    { categoryName: string; count: number; totalVnd: number }
  >();

  for (const row of rows) {
    if (row.dateStatus === "unknown" || !row.transactionDate) {
      unknownCount += 1;
      if (row.transactionType === "income") unknownIncomeVnd += row.amountVnd;
      else unknownExpenseVnd += row.amountVnd;
      continue;
    }

    exactCount += 1;
    if (row.transactionType === "income") {
      exactIncomeVnd += row.amountVnd;
    } else {
      exactExpenseVnd += row.amountVnd;
      const key = row.categoryName;
      const existing = expenseByCategory.get(key) ?? {
        categoryName: key,
        count: 0,
        totalVnd: 0,
      };
      existing.count += 1;
      existing.totalVnd += row.amountVnd;
      expenseByCategory.set(key, existing);
    }
  }

  const lines: string[] = [];

  // 1. Tiêu đề & metadata
  lines.push(joinCsvRow(["BÁO CÁO GIAO DỊCH VÍ THÔNG MINH (SMART WALLET)"], delimiter));
  lines.push(joinCsvRow(["Kỳ báo cáo", options.periodLabel ?? "Tất cả thời gian"], delimiter));
  lines.push(joinCsvRow(["Bộ lọc áp dụng", options.filterLabel ?? "Tất cả giao dịch"], delimiter));
  if (options.exportedAtLabel) {
    lines.push(joinCsvRow(["Thời điểm xuất", options.exportedAtLabel], delimiter));
  }
  lines.push(joinCsvRow(["Đơn vị tiền tệ", "VND (số nguyên dương)"], delimiter));
  lines.push("");

  // 2. Tổng hợp nhanh (cô lập giao dịch chưa xác định ngày — INV-03)
  lines.push(
    joinCsvRow(["TỔNG HỢP NHANH (CHỈ TÍNH GIAO DỊCH CÓ NGÀY CHÍNH XÁC)"], delimiter)
  );
  lines.push(joinCsvRow(["Chỉ tiêu", "Giá trị"], delimiter));
  lines.push(joinCsvRow(["Số giao dịch hợp lệ trong kỳ", exactCount], delimiter));
  lines.push(joinCsvRow(["Tổng thu (VND)", exactIncomeVnd], delimiter));
  lines.push(joinCsvRow(["Tổng chi (VND)", exactExpenseVnd], delimiter));
  lines.push(
    joinCsvRow(["Chênh lệch ròng (VND)", exactIncomeVnd - exactExpenseVnd], delimiter)
  );

  if (unknownCount > 0) {
    lines.push(
      joinCsvRow(
        ["Giao dịch chưa xác định ngày (không cộng tổng kỳ)", unknownCount],
        delimiter
      )
    );
    lines.push(
      joinCsvRow(["Thu chưa xác định ngày (VND)", unknownIncomeVnd], delimiter)
    );
    lines.push(
      joinCsvRow(["Chi chưa xác định ngày (VND)", unknownExpenseVnd], delimiter)
    );
  }
  lines.push("");

  // 3. Phân bổ chi tiêu theo danh mục
  const categoryBreakdown = Array.from(expenseByCategory.values()).sort(
    (a, b) => b.totalVnd - a.totalVnd
  );
  if (categoryBreakdown.length > 0 && exactExpenseVnd > 0) {
    lines.push(
      joinCsvRow(["PHÂN BỔ CHI TIÊU THEO DANH MỤC (NGÀY CHÍNH XÁC)"], delimiter)
    );
    lines.push(
      joinCsvRow(["Danh mục", "Số giao dịch", "Tổng chi (VND)", "Tỷ trọng (%)"], delimiter)
    );
    for (const item of categoryBreakdown) {
      const pct = Math.round((item.totalVnd / exactExpenseVnd) * 1000) / 10;
      lines.push(
        joinCsvRow([item.categoryName, item.count, item.totalVnd, pct], delimiter)
      );
    }
    lines.push("");
  }

  // 4. Bảng chi tiết 12 cột + dòng tổng cộng tĩnh
  lines.push(joinCsvRow(["CHI TIẾT GIAO DỊCH"], delimiter));
  lines.push(joinCsvRow(detailHeader, delimiter));
  lines.push(...detailRows);

  if (exactCount > 0) {
    lines.push(
      joinCsvRow(
        [
          "",
          "",
          "",
          "Chính xác",
          "",
          "TỔNG CỘNG (Ngày chính xác)",
          exactIncomeVnd,
          exactExpenseVnd,
          exactIncomeVnd - exactExpenseVnd,
          "",
          "",
          `${exactCount} giao dịch có ngày chính xác`,
        ],
        delimiter
      )
    );
  }

  return `${UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

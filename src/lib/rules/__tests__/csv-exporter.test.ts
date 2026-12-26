import { describe, expect, it } from "vitest";
import {
  buildTransactionsCsv,
  escapeCsvFormulaCell,
  formatCsvCell,
  formatCsvCellWithDelimiter,
  type CsvTransactionRow,
} from "@/lib/rules/csv-exporter";

const SAMPLE_ROWS: CsvTransactionRow[] = [
  {
    transactionDate: "2026-12-26",
    dateStatus: "exact",
    transactionType: "income",
    amountVnd: 5_000_000,
    categoryName: "Lương & Trợ cấp",
    inputSource: "manual",
    categorySource: "manual",
    note: "Lương tháng 12",
  },
  {
    transactionDate: "2026-12-25",
    dateStatus: "exact",
    transactionType: "expense",
    amountVnd: 45_000,
    categoryName: "Ăn uống",
    inputSource: "voice_ai",
    categorySource: "keyword_mapping",
    note: "=SUM(A1:A2)",
  },
  {
    transactionDate: "2026-12-24",
    dateStatus: "exact",
    transactionType: "expense",
    amountVnd: 155_000,
    categoryName: "Di chuyển",
    inputSource: "text_ai",
    categorySource: "merchant_mapping",
    note: "Grab đi học",
  },
  {
    transactionDate: null,
    dateStatus: "unknown",
    transactionType: "expense",
    amountVnd: 300_000,
    categoryName: "Mua sắm",
    inputSource: "voice_ai",
    categorySource: "llm_suggestion",
    note: "Quên ngày mua áo",
  },
];

describe("csv-exporter (D-14, INV-03, UTF-8 BOM & formula injection)", () => {
  it("chèn UTF-8 BOM (EF BB BF) ở đầu file CSV", () => {
    const csv = buildTransactionsCsv([]);
    const bytes = new TextEncoder().encode(csv);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("escape các ký tự nguy hiểm chống CSV Formula Injection (kể cả khoảng trắng đầu dòng)", () => {
    expect(escapeCsvFormulaCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvFormulaCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvFormulaCell("-10")).toBe("'-10");
    expect(escapeCsvFormulaCell("@cmd")).toBe("'@cmd");
    expect(escapeCsvFormulaCell("\t=1")).toBe("'\t=1");
    expect(escapeCsvFormulaCell("\r=1")).toBe("'\r=1");
    expect(escapeCsvFormulaCell("  =SUM(A1)")).toBe("'  =SUM(A1)");
    expect(escapeCsvFormulaCell(" +cmd")).toBe("' +cmd");
    expect(escapeCsvFormulaCell("Ăn phở bò")).toBe("Ăn phở bò");
  });

  it("bọc ngoặc kép chuẩn khi chuỗi chứa dấu phẩy, chấm phẩy hoặc ngoặc kép", () => {
    expect(formatCsvCell('Phở, "đặc biệt"')).toBe('"Phở, ""đặc biệt"""');
    expect(formatCsvCellWithDelimiter("Phở; tái", ";")).toBe('"Phở; tái"');
    expect(formatCsvCellWithDelimiter("Phở, tái", ";")).toBe("Phở, tái");
    const csv = buildTransactionsCsv([SAMPLE_ROWS[1]]);
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain("Giọng nói AI");
    expect(csv).toContain("Quy tắc từ khóa");
  });

  it("xuất chế độ report đầy đủ tổng hợp, cô lập unknown (INV-03), phân bổ danh mục và tổng cộng tĩnh", () => {
    const csv = buildTransactionsCsv(SAMPLE_ROWS, {
      format: "report",
      periodLabel: "Tháng 12/2026",
      filterLabel: "Tất cả giao dịch",
      exportedAtLabel: "26/12/2026 17:00 (GMT+7)",
      dateFormat: "vn",
    });

    expect(csv).toContain("BÁO CÁO GIAO DỊCH VÍ THÔNG MINH");
    expect(csv).toContain("Tháng 12/2026");
    expect(csv).toContain("Số giao dịch hợp lệ trong kỳ,3");
    expect(csv).toContain("Tổng thu (VND),5000000");
    expect(csv).toContain("Tổng chi (VND),200000");
    expect(csv).toContain("Chênh lệch ròng (VND),4800000");
    expect(csv).toContain("Giao dịch chưa xác định ngày (không cộng tổng kỳ),1");
    expect(csv).toContain("Chi chưa xác định ngày (VND),300000");
    expect(csv).toContain("PHÂN BỔ CHI TIÊU THEO DANH MỤC (NGÀY CHÍNH XÁC)");
    expect(csv).toContain("Di chuyển,1,155000,77.5");
    expect(csv).toContain("Ăn uống,1,45000,22.5");
    // Không chứa công thức Excel động
    expect(csv).not.toContain(",=SUM(");
    // Ngày Việt Nam kèm thứ
    expect(csv).toContain("26/12/2026,Thứ 7");
    expect(csv).toContain("25/12/2026,Thứ 6");
    expect(csv).toContain("TỔNG CỘNG (Ngày chính xác),5000000,200000,4800000");
  });

  it("xuất chế độ raw bảng phẳng và hỗ trợ dấu phân cách chấm phẩy (;)", () => {
    const csv = buildTransactionsCsv([SAMPLE_ROWS[1]], {
      format: "raw",
      delimiter: ";",
      dateFormat: "iso",
    });
    const bytes = new TextEncoder().encode(csv);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv).not.toContain("BÁO CÁO GIAO DỊCH");
    expect(csv).toContain("STT;Ngày;Thứ;Trạng thái ngày;Loại;Danh mục");
    expect(csv).toContain("2026-12-25;Thứ 6;Chính xác;Chi;Ăn uống");
  });

  it("xử lý danh sách rỗng vẫn trả về file CSV hợp lệ có BOM", () => {
    const csv = buildTransactionsCsv([], {
      format: "report",
      periodLabel: "Tháng 01/2026",
    });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Số giao dịch hợp lệ trong kỳ,0");
    expect(csv).toContain("CHI TIẾT GIAO DỊCH");
  });
});

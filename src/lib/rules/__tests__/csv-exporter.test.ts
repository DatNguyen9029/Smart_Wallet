import { describe, expect, it } from "vitest";
import {
  buildTransactionsCsv,
  escapeCsvFormulaCell,
  formatCsvCell,
} from "@/lib/rules/csv-exporter";

describe("csv-exporter (D-14, UTF-8 BOM & formula injection)", () => {
  it("chèn UTF-8 BOM (EF BB BF) ở đầu file CSV", () => {
    const csv = buildTransactionsCsv([]);
    const bytes = new TextEncoder().encode(csv);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("escape các ký tự nguy hiểm chống CSV Formula Injection", () => {
    expect(escapeCsvFormulaCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvFormulaCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvFormulaCell("-10")).toBe("'-10");
    expect(escapeCsvFormulaCell("@cmd")).toBe("'@cmd");
    expect(escapeCsvFormulaCell("\t=1")).toBe("'\t=1");
    expect(escapeCsvFormulaCell("\r=1")).toBe("'\r=1");
    expect(escapeCsvFormulaCell("Ăn phở bò")).toBe("Ăn phở bò");
  });

  it("bọc ngoặc kép chuẩn khi chuỗi chứa dấu phẩy hoặc dấu ngoặc kép", () => {
    expect(formatCsvCell('Phở, "đặc biệt"')).toBe('"Phở, ""đặc biệt"""');
    const csv = buildTransactionsCsv([
      {
        transactionDate: "2026-12-26",
        dateStatus: "exact",
        transactionType: "expense",
        amountVnd: 45000,
        categoryName: "Ăn uống",
        inputSource: "voice_ai",
        note: "=SUM(A1)",
      },
    ]);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("Giọng nói AI");
  });
});

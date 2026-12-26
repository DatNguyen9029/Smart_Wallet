import { describe, expect, it } from "vitest";
import { computeMonthlyReport } from "@/lib/rules/report-calculator";

describe("report-calculator (SPEC.md §5.4)", () => {
  it("tách riêng giao dịch unknown khỏi tổng thu/chi tháng", () => {
    const summary = computeMonthlyReport(
      [
        {
          transactionType: "income",
          amountVnd: 3_000_000,
          categoryId: "c-sal",
          categoryName: "Lương & Trợ cấp",
          transactionDate: "2026-12-05",
          dateStatus: "exact",
        },
        {
          transactionType: "expense",
          amountVnd: 100_000,
          categoryId: "c-food",
          categoryName: "Ăn uống",
          transactionDate: "2026-12-05",
          dateStatus: "exact",
        },
        {
          transactionType: "expense",
          amountVnd: 200_000,
          categoryId: "c-move",
          categoryName: "Di chuyển",
          categoryIcon: "car",
          transactionDate: "2026-12-10",
          dateStatus: "exact",
        },
        {
          transactionType: "expense",
          amountVnd: 500_000,
          categoryId: "c-food",
          categoryName: "Ăn uống",
          transactionDate: null,
          dateStatus: "unknown",
        },
      ],
      "2026-12"
    );

    expect(summary.totalIncomeVnd).toBe(3_000_000);
    expect(summary.totalExpenseVnd).toBe(300_000);
    expect(summary.netVnd).toBe(2_700_000);
    expect(summary.exactCount).toBe(3);
    expect(summary.unknownCount).toBe(1);
    expect(summary.unknownExpenseVnd).toBe(500_000);
    expect(summary.dailySeries).toHaveLength(31);
    expect(summary.expenseByCategory[0]).toMatchObject({
      categoryId: "c-move",
      categoryIcon: "car",
      totalVnd: 200_000,
    });
  });
});

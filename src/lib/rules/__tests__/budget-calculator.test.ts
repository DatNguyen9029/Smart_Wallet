import { describe, expect, it } from "vitest";
import {
  computeBudgetProgress,
  getBudgetAlertLevel,
} from "@/lib/rules/budget-calculator";

describe("budget-calculator (SPEC.md §5.3)", () => {
  it("kiểm tra đúng ngưỡng cảnh báo 79.9% / 80.0% / 100.0%", () => {
    expect(getBudgetAlertLevel(799_000, 1_000_000)).toBe("ok");
    expect(getBudgetAlertLevel(800_000, 1_000_000)).toBe("warning_80");
    expect(getBudgetAlertLevel(999_999, 1_000_000)).toBe("warning_80");
    expect(getBudgetAlertLevel(1_000_000, 1_000_000)).toBe("exceeded_100");
    expect(getBudgetAlertLevel(1_250_000, 1_000_000)).toBe("exceeded_100");
  });

  it("chỉ cộng giao dịch chi đã xác nhận exact trong đúng tháng, bỏ qua income và unknown", () => {
    const progress = computeBudgetProgress(
      [
        {
          id: "b1",
          categoryId: "c-food",
          categoryName: "Ăn uống",
          categoryIcon: "utensils",
          monthKey: "2026-12",
          limitVnd: 1_000_000,
        },
      ],
      [
        {
          transactionType: "expense",
          amountVnd: 800_000,
          categoryId: "c-food",
          transactionDate: "2026-12-10",
          dateStatus: "exact",
        },
        {
          transactionType: "expense",
          amountVnd: 500_000,
          categoryId: "c-food",
          transactionDate: null,
          dateStatus: "unknown", // không được cộng!
        },
        {
          transactionType: "income",
          amountVnd: 300_000,
          categoryId: "c-food",
          transactionDate: "2026-12-11",
          dateStatus: "exact", // không được cộng!
        },
        {
          transactionType: "expense",
          amountVnd: 200_000,
          categoryId: "c-food",
          transactionDate: "2026-11-30",
          dateStatus: "exact", // khác tháng!
        },
      ],
      "2026-12"
    );

    expect(progress).toHaveLength(1);
    expect(progress[0]).toMatchObject({
      spentVnd: 800_000,
      remainingVnd: 200_000,
      percent: 80,
      alertLevel: "warning_80",
      categoryIcon: "utensils",
    });
  });
});

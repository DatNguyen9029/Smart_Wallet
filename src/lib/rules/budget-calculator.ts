/**
 * Tính toán tiến độ ngân sách tháng (SPEC.md §5.3, TEST_PLAN.md §2.4).
 * - CHỈ cộng giao dịch `transaction_type === "expense"`, đã xác nhận và `date_status === "exact"`
 *   trong đúng tháng `monthKey` (`YYYY-MM`).
 * - Giao dịch `income` và `date_status === "unknown"` TUYỆT ĐỐI không cộng vào ngân sách.
 */

export type BudgetAlertLevel = "ok" | "warning_80" | "exceeded_100";

export interface BudgetRowInput {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryIcon?: string | null;
  monthKey: string;
  limitVnd: number;
}

export interface BudgetTransactionInput {
  transactionType: "expense" | "income";
  amountVnd: number;
  categoryId: string;
  transactionDate: string | null;
  dateStatus: "exact" | "unknown";
}

export interface BudgetProgressItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryIcon?: string | null;
  monthKey: string;
  limitVnd: number;
  spentVnd: number;
  remainingVnd: number;
  percent: number;
  alertLevel: BudgetAlertLevel;
}

export function getBudgetAlertLevel(
  spentVnd: number,
  limitVnd: number
): BudgetAlertLevel {
  if (limitVnd <= 0) return "ok";
  if (spentVnd >= limitVnd) return "exceeded_100";
  // Dùng nhân số nguyên để tránh sai số dấu phẩy động ở mốc 80.0%
  if (spentVnd * 100 >= limitVnd * 80) return "warning_80";
  return "ok";
}

export function computeBudgetProgress(
  budgets: BudgetRowInput[],
  transactions: BudgetTransactionInput[],
  monthKey: string
): BudgetProgressItem[] {
  const spentByCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.transactionType !== "expense") continue;
    if (tx.dateStatus !== "exact" || !tx.transactionDate) continue;
    if (!tx.transactionDate.startsWith(`${monthKey}-`)) continue;

    spentByCategory.set(
      tx.categoryId,
      (spentByCategory.get(tx.categoryId) ?? 0) + tx.amountVnd
    );
  }

  return budgets
    .filter((b) => b.monthKey === monthKey)
    .map((b) => {
      const spentVnd = spentByCategory.get(b.categoryId) ?? 0;
      const percent =
        b.limitVnd > 0
          ? Math.round((spentVnd / b.limitVnd) * 1000) / 10
          : 0;
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.categoryName,
        categoryIcon: b.categoryIcon ?? null,
        monthKey: b.monthKey,
        limitVnd: b.limitVnd,
        spentVnd,
        remainingVnd: b.limitVnd - spentVnd,
        percent,
        alertLevel: getBudgetAlertLevel(spentVnd, b.limitVnd),
      };
    })
    .sort((a, b) => b.percent - a.percent);
}

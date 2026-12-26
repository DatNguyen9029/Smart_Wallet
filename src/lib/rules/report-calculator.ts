/**
 * Tính toán báo cáo tổng quan tháng (SPEC.md §5.4).
 * - Tổng thu / tổng chi / chênh lệch CHỈ tính giao dịch `date_status === "exact"` thuộc `monthKey`.
 * - Giao dịch `date_status === "unknown"` được gom vào mục riêng, KHÔNG cộng vào tổng tháng.
 */

export interface ReportTransactionInput {
  transactionType: "expense" | "income";
  amountVnd: number;
  categoryId: string;
  categoryName: string;
  categoryIcon?: string | null;
  transactionDate: string | null;
  dateStatus: "exact" | "unknown";
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  categoryIcon?: string | null;
  totalVnd: number;
  percent: number;
  count: number;
}

export interface DailySeriesItem {
  date: string;
  day: number;
  incomeVnd: number;
  expenseVnd: number;
}

export interface MonthlyReportSummary {
  monthKey: string;
  totalIncomeVnd: number;
  totalExpenseVnd: number;
  netVnd: number;
  exactCount: number;
  unknownCount: number;
  unknownExpenseVnd: number;
  unknownIncomeVnd: number;
  expenseByCategory: CategoryBreakdownItem[];
  dailySeries: DailySeriesItem[];
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return 30;
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function computeMonthlyReport(
  transactions: ReportTransactionInput[],
  monthKey: string
): MonthlyReportSummary {
  let totalIncomeVnd = 0;
  let totalExpenseVnd = 0;
  let exactCount = 0;
  let unknownCount = 0;
  let unknownExpenseVnd = 0;
  let unknownIncomeVnd = 0;

  const categoryMap = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      categoryIcon: string | null;
      totalVnd: number;
      count: number;
    }
  >();

  const daysInMonth = getDaysInMonth(monthKey);
  const dailyMap = new Map<number, { incomeVnd: number; expenseVnd: number }>();

  for (const tx of transactions) {
    if (tx.dateStatus === "unknown" || !tx.transactionDate) {
      unknownCount += 1;
      if (tx.transactionType === "expense") unknownExpenseVnd += tx.amountVnd;
      else unknownIncomeVnd += tx.amountVnd;
      continue;
    }

    if (!tx.transactionDate.startsWith(`${monthKey}-`)) {
      continue;
    }

    exactCount += 1;
    const dayNum = Number.parseInt(tx.transactionDate.slice(8, 10), 10);
    const bucket = dailyMap.get(dayNum) ?? { incomeVnd: 0, expenseVnd: 0 };

    if (tx.transactionType === "income") {
      totalIncomeVnd += tx.amountVnd;
      bucket.incomeVnd += tx.amountVnd;
    } else {
      totalExpenseVnd += tx.amountVnd;
      bucket.expenseVnd += tx.amountVnd;

      const catEntry = categoryMap.get(tx.categoryId) ?? {
        categoryId: tx.categoryId,
        categoryName: tx.categoryName,
        categoryIcon: tx.categoryIcon ?? null,
        totalVnd: 0,
        count: 0,
      };
      if (!catEntry.categoryIcon && tx.categoryIcon) {
        catEntry.categoryIcon = tx.categoryIcon;
      }
      catEntry.totalVnd += tx.amountVnd;
      catEntry.count += 1;
      categoryMap.set(tx.categoryId, catEntry);
    }

    dailyMap.set(dayNum, bucket);
  }

  const expenseByCategory: CategoryBreakdownItem[] = Array.from(
    categoryMap.values()
  )
    .map((item) => ({
      ...item,
      percent:
        totalExpenseVnd > 0
          ? Math.round((item.totalVnd / totalExpenseVnd) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.totalVnd - a.totalVnd);

  const dailySeries: DailySeriesItem[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const bucket = dailyMap.get(day) ?? { incomeVnd: 0, expenseVnd: 0 };
    dailySeries.push({
      date: `${monthKey}-${String(day).padStart(2, "0")}`,
      day,
      incomeVnd: bucket.incomeVnd,
      expenseVnd: bucket.expenseVnd,
    });
  }

  return {
    monthKey,
    totalIncomeVnd,
    totalExpenseVnd,
    netVnd: totalIncomeVnd - totalExpenseVnd,
    exactCount,
    unknownCount,
    unknownExpenseVnd,
    unknownIncomeVnd,
    expenseByCategory,
    dailySeries,
  };
}

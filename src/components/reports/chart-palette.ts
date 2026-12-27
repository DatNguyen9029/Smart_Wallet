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

export const EVIL_CATEGORY_COLORS = [
  "#0d9488", // teal-600
  "#6366f1", // indigo-500
  "#f59e0b", // amber-500
  "#f43f5e", // rose-500
  "#10b981", // emerald-500
  "#8b5cf6", // violet-500
  "#0ea5e9", // sky-500
  "#64748b", // slate-500
] as const;

export function getCategoryColor(index: number): string {
  return EVIL_CATEGORY_COLORS[index % EVIL_CATEGORY_COLORS.length];
}

export function formatShortVndAxis(value: number): string {
  if (value >= 1_000_000) {
    const tr = value / 1_000_000;
    return `${tr % 1 === 0 ? tr.toFixed(0) : tr.toFixed(1)}tr`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(value);
}

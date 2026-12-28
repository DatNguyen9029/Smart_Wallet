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

/** Bảng màu "Sổ tay sống": mực rêu, đỏ son, nghệ, lam trầm… */
export const EVIL_CATEGORY_COLORS = [
  "#264e3d", // xanh rêu
  "#c24e36", // đỏ son
  "#c8952e", // nghệ
  "#3f6f82", // lam trầm
  "#6c4c5a", // mận trầm
  "#3d875f", // lá
  "#b04f33", // đất nung
  "#756a5b", // mực nhạt
] as const;

export const INCOME_CHART_COLOR = "#2f7a57";
export const EXPENSE_CHART_COLOR = "#c24e36";
export const CHART_GRID_COLOR = "#e7dccb";
export const CHART_TICK_COLOR = "#756a5b";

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

/**
 * Pure UTC-safe helpers for Vietnamese month & date pickers.
 * All date arithmetic uses integer year/month/day or Date.UTC so local device
 * timezones can never shift a calendar day.
 */

export interface MonthParts {
  year: number;
  month: number; // 1..12
}

export interface DateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface CalendarDayCell {
  iso: string; // YYYY-MM-DD
  day: number;
  inCurrentMonth: boolean;
  isSunday: boolean;
  isSaturday: boolean;
}

const ISO_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ISO_DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatMonthIso(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}`;
}

export function formatDateIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

export function parseMonthIso(value: string | null | undefined): MonthParts | null {
  if (!value) return null;
  const m = ISO_MONTH_RE.exec(value.trim());
  if (!m) return null;
  return {
    year: Number.parseInt(m[1], 10),
    month: Number.parseInt(m[2], 10),
  };
}

export function parseDateIso(value: string | null | undefined): DateParts | null {
  if (!value) return null;
  const m = ISO_DATE_RE.exec(value.trim());
  if (!m) return null;
  const year = Number.parseInt(m[1], 10);
  const month = Number.parseInt(m[2], 10);
  const day = Number.parseInt(m[3], 10);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftMonthIso(monthIso: string, deltaMonths: number): string {
  const parsed = parseMonthIso(monthIso);
  if (!parsed) return monthIso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1 + deltaMonths, 1));
  return formatMonthIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1);
}

export function shiftDateIso(dateIso: string, deltaDays: number): string {
  const parsed = parseDateIso(dateIso);
  if (!parsed) return dateIso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatDateIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Current date (YYYY-MM-DD) in Asia/Ho_Chi_Minh timezone.
 */
export function getVnTodayIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getVnCurrentMonthIso(now = new Date()): string {
  return getVnTodayIso(now).slice(0, 7);
}

export function isDateOutOfBounds(
  iso: string,
  min?: string,
  max?: string
): boolean {
  if (min && iso < min) return true;
  if (max && iso > max) return true;
  return false;
}

export function isMonthOutOfBounds(
  monthIso: string,
  minMonth?: string,
  maxMonth?: string
): boolean {
  if (minMonth && monthIso < minMonth) return true;
  if (maxMonth && monthIso > maxMonth) return true;
  return false;
}

/**
 * Builds a Monday-first calendar grid (35 or 42 cells) for Vietnamese calendars.
 * Columns: T2 (Mon), T3, T4, T5, T6, T7 (Sat), CN (Sun).
 */
export function buildMonthCalendarGrid(
  year: number,
  month: number
): CalendarDayCell[] {
  const firstDowUtc = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  // Convert Sunday=0..Saturday=6 into Monday-first offset 0..6
  const leadingOffset = (firstDowUtc + 6) % 7;
  const daysInCurr = getDaysInMonth(year, month);
  const totalCells = leadingOffset + daysInCurr <= 35 ? 35 : 42;

  const prevMonthDate = new Date(Date.UTC(year, month - 2, 1));
  const prevYear = prevMonthDate.getUTCFullYear();
  const prevMonth = prevMonthDate.getUTCMonth() + 1;
  const daysInPrev = getDaysInMonth(prevYear, prevMonth);

  const nextMonthDate = new Date(Date.UTC(year, month, 1));
  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonth = nextMonthDate.getUTCMonth() + 1;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const col = i % 7;
    const isSaturday = col === 5;
    const isSunday = col === 6;

    if (i < leadingOffset) {
      const day = daysInPrev - leadingOffset + i + 1;
      cells.push({
        iso: formatDateIso(prevYear, prevMonth, day),
        day,
        inCurrentMonth: false,
        isSaturday,
        isSunday,
      });
    } else if (i < leadingOffset + daysInCurr) {
      const day = i - leadingOffset + 1;
      cells.push({
        iso: formatDateIso(year, month, day),
        day,
        inCurrentMonth: true,
        isSaturday,
        isSunday,
      });
    } else {
      const day = i - leadingOffset - daysInCurr + 1;
      cells.push({
        iso: formatDateIso(nextYear, nextMonth, day),
        day,
        inCurrentMonth: false,
        isSaturday,
        isSunday,
      });
    }
  }
  return cells;
}

export function formatMonthTriggerLabel(
  monthIso: string,
  compact = false
): string {
  const parsed = parseMonthIso(monthIso);
  if (!parsed) return "Chọn tháng";
  return compact
    ? `Thg ${parsed.month}/${parsed.year}`
    : `Tháng ${parsed.month}/${parsed.year}`;
}

export function formatMonthHeading(year: number, month: number): string {
  return `Tháng ${month}, ${year}`;
}

/**
 * Định dạng ngày ISO (YYYY-MM-DD) kèm thứ trong tuần tiếng Việt,
 * luôn tính qua Date.UTC để tránh lệch múi giờ trên thiết bị người dùng.
 */

const FULL_WEEKDAYS = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
] as const;

const SHORT_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

export function formatVnDateWithWeekday(
  isoDate: string | null | undefined,
  options?: { short?: boolean }
): string {
  if (!isoDate || !isoDate.trim()) return "Chưa rõ ngày";
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return isoDate;
  }

  const dow = dt.getUTCDay();
  const weekday = options?.short ? SHORT_WEEKDAYS[dow] : FULL_WEEKDAYS[dow];
  return `${weekday}, ${match[3]}/${match[2]}/${match[1]}`;
}

import { describe, expect, it } from "vitest";
import {
  buildMonthCalendarGrid,
  formatMonthHeading,
  formatMonthTriggerLabel,
  getDaysInMonth,
  isDateOutOfBounds,
  isMonthOutOfBounds,
  parseDateIso,
  parseMonthIso,
  shiftDateIso,
  shiftMonthIso,
} from "@/lib/format/calendar";

describe("calendar helpers", () => {
  it("parses valid and invalid ISO months/dates safely", () => {
    expect(parseMonthIso("2026-04")).toEqual({ year: 2026, month: 4 });
    expect(parseMonthIso("2026-13")).toBeNull();
    expect(parseMonthIso("")).toBeNull();

    expect(parseDateIso("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseDateIso("2025-02-29")).toBeNull();
    expect(parseDateIso("not-a-date")).toBeNull();
  });

  it("handles leap-year day counts and shifting across year boundaries", () => {
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2025, 2)).toBe(28);
    expect(shiftMonthIso("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthIso("2026-12", 1)).toBe("2027-01");
    expect(shiftDateIso("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDateIso("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("builds a Monday-first calendar grid with accurate leading/trailing cells", () => {
    // 2026-04-01 is Wednesday (column index 2 in Mon-first grid)
    const grid = buildMonthCalendarGrid(2026, 4);
    expect(grid).toHaveLength(35);
    expect(grid[0]).toMatchObject({
      iso: "2026-03-30",
      day: 30,
      inCurrentMonth: false,
      isSunday: false,
    });
    expect(grid[2]).toMatchObject({
      iso: "2026-04-01",
      day: 1,
      inCurrentMonth: true,
    });
    // Sunday is index 6 (2026-04-05)
    expect(grid[6]).toMatchObject({
      iso: "2026-04-05",
      day: 5,
      inCurrentMonth: true,
      isSunday: true,
    });
    expect(grid[34]).toMatchObject({
      iso: "2026-05-03",
      day: 3,
      inCurrentMonth: false,
      isSunday: true,
    });

    // Month starting on Sunday with 31 days needs 42 cells (e.g., 2026-11 starts Sun, 30d = 36 -> 42)
    const sixRowGrid = buildMonthCalendarGrid(2026, 11);
    expect(sixRowGrid).toHaveLength(42);
    expect(sixRowGrid[6]).toMatchObject({
      iso: "2026-11-01",
      inCurrentMonth: true,
      isSunday: true,
    });
  });

  it("checks min/max bounds for dates and months", () => {
    expect(isDateOutOfBounds("2026-04-15", "2026-04-01", "2026-04-20")).toBe(false);
    expect(isDateOutOfBounds("2026-03-31", "2026-04-01", "2026-04-20")).toBe(true);
    expect(isDateOutOfBounds("2026-04-21", "2026-04-01", "2026-04-20")).toBe(true);

    expect(isMonthOutOfBounds("2026-04", "2026-01", "2026-12")).toBe(false);
    expect(isMonthOutOfBounds("2027-01", "2026-01", "2026-12")).toBe(true);
  });

  it("formats Vietnamese month labels cleanly", () => {
    expect(formatMonthTriggerLabel("2027-01")).toBe("Tháng 1/2027");
    expect(formatMonthTriggerLabel("2027-01", true)).toBe("Thg 1/2027");
    expect(formatMonthTriggerLabel("")).toBe("Chọn tháng");
    expect(formatMonthHeading(2027, 1)).toBe("Tháng 1, 2027");
  });
});

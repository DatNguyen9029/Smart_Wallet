import { describe, expect, it } from "vitest";
import { formatVnDateWithWeekday } from "@/lib/format/date";

describe("formatVnDateWithWeekday", () => {
  it("hiển thị đúng đủ 7 thứ trong tuần dạng đầy đủ", () => {
    expect(formatVnDateWithWeekday("2026-12-20")).toBe("Chủ nhật, 20/12/2026");
    expect(formatVnDateWithWeekday("2026-12-21")).toBe("Thứ 2, 21/12/2026");
    expect(formatVnDateWithWeekday("2026-12-22")).toBe("Thứ 3, 22/12/2026");
    expect(formatVnDateWithWeekday("2026-12-23")).toBe("Thứ 4, 23/12/2026");
    expect(formatVnDateWithWeekday("2026-12-24")).toBe("Thứ 5, 24/12/2026");
    expect(formatVnDateWithWeekday("2026-12-25")).toBe("Thứ 6, 25/12/2026");
    expect(formatVnDateWithWeekday("2026-12-26")).toBe("Thứ 7, 26/12/2026");
  });

  it("hiển thị đúng dạng rút gọn (CN, T2..T7)", () => {
    expect(formatVnDateWithWeekday("2026-12-20", { short: true })).toBe(
      "CN, 20/12/2026"
    );
    expect(formatVnDateWithWeekday("2026-12-26", { short: true })).toBe(
      "T7, 26/12/2026"
    );
  });

  it("xử lý an toàn giá trị rỗng hoặc không hợp lệ", () => {
    expect(formatVnDateWithWeekday(null)).toBe("Chưa rõ ngày");
    expect(formatVnDateWithWeekday("")).toBe("Chưa rõ ngày");
    expect(formatVnDateWithWeekday("2026-13-40")).toBe("2026-13-40");
  });
});

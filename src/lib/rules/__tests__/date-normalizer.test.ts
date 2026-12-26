import { describe, expect, it } from "vitest";
import {
  getTodayVnDate,
  normalizeVietnameseDate,
} from "@/lib/rules/date-normalizer";

describe("date-normalizer (INV-03, Asia/Ho_Chi_Minh)", () => {
  it("chuyển đổi đúng mốc sát nửa đêm UTC sang ngày Việt Nam (+7)", () => {
    // 2026-12-25T18:30:00Z == 2026-12-26 01:30:00+07:00
    const capturedAt = "2026-12-25T18:30:00.000Z";
    expect(getTodayVnDate(capturedAt)).toBe("2026-12-26");

    const today = normalizeVietnameseDate("sáng nay", capturedAt);
    expect(today).toEqual({
      status: "ok",
      transactionDate: "2026-12-26",
      dateStatus: "exact",
      warnings: [],
    });

    const yesterday = normalizeVietnameseDate("hôm qua", capturedAt);
    expect(yesterday).toEqual({
      status: "ok",
      transactionDate: "2026-12-25",
      dateStatus: "exact",
      warnings: [],
    });

    const twoDaysAgo = normalizeVietnameseDate("hôm kia", capturedAt);
    expect(twoDaysAgo).toEqual({
      status: "ok",
      transactionDate: "2026-12-24",
      dateStatus: "exact",
      warnings: [],
    });
  });

  it("gán date_status='unknown' cho các cụm thời gian mơ hồ", () => {
    const capturedAt = "2026-12-26T05:00:00.000Z";
    for (const expr of ["tuần rồi", "tháng trước", "hôm bữa", "mấy hôm trước"]) {
      const res = normalizeVietnameseDate(expr, capturedAt);
      expect(res).toEqual({
        status: "ok",
        transactionDate: null,
        dateStatus: "unknown",
        warnings: ["DATE_UNKNOWN"],
      });
    }
  });

  it("chặn tuyệt đối ngày tương lai", () => {
    const capturedAt = "2026-12-26T05:00:00.000Z";
    for (const expr of ["ngày mai", "thứ bảy tuần sau", "28/12/2026", "2027-01-01"]) {
      const res = normalizeVietnameseDate(expr, capturedAt);
      expect(res.status, `expr="${expr}"`).toBe("future_blocked");
      if (res.status === "future_blocked") {
        expect(res.errorCode).toBe("FUTURE_DATE_BLOCKED");
      }
    }
  });

  it("hợp lệ hóa ngày tuyệt đối trong quá khứ", () => {
    const capturedAt = "2026-12-26T05:00:00.000Z";
    const res = normalizeVietnameseDate("ngày 15 tháng 12", capturedAt);
    expect(res).toEqual({
      status: "ok",
      transactionDate: "2026-12-15",
      dateStatus: "exact",
      warnings: [],
    });
  });
});

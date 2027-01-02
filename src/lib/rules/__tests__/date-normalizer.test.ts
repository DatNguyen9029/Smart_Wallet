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

  it("chuẩn hóa đúng các cách nói thứ trong tuần tiếng Việt (INV-03)", () => {
    // 2026-12-26 là Thứ Bảy (isoDow=6)
    const satCaptured = "2026-12-26T05:00:00.000Z";
    for (const expr of ["hôm thứ năm này", "thứ 5 tuần này", "tối thứ 5 này"]) {
      expect(normalizeVietnameseDate(expr, satCaptured), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: "2026-12-24",
        dateStatus: "exact",
        warnings: [],
      });
    }

    expect(normalizeVietnameseDate("thứ năm tuần trước", satCaptured)).toEqual({
      status: "ok",
      transactionDate: "2026-12-17",
      dateStatus: "exact",
      warnings: [],
    });
    expect(normalizeVietnameseDate("chủ nhật tuần rồi", satCaptured)).toEqual({
      status: "ok",
      transactionDate: "2026-12-20",
      dateStatus: "exact",
      warnings: [],
    });

    // 2026-12-22 là Thứ Ba (isoDow=2)
    const tueCaptured = "2026-12-22T05:00:00.000Z";
    expect(normalizeVietnameseDate("hôm thứ năm", tueCaptured)).toEqual({
      status: "ok",
      transactionDate: "2026-12-17",
      dateStatus: "exact",
      warnings: [],
    });
    expect(normalizeVietnameseDate("thứ sáu tuần này", tueCaptured)).toMatchObject({
      status: "future_blocked",
      errorCode: "FUTURE_DATE_BLOCKED",
    });
    expect(normalizeVietnameseDate("thứ năm tới", tueCaptured)).toMatchObject({
      status: "future_blocked",
      errorCode: "FUTURE_DATE_BLOCKED",
    });

    // 2026-12-24 là Thứ Năm (isoDow=4)
    const thuCaptured = "2026-12-24T05:00:00.000Z";
    expect(normalizeVietnameseDate("thứ năm vừa rồi", thuCaptured)).toEqual({
      status: "ok",
      transactionDate: "2026-12-17",
      dateStatus: "exact",
      warnings: [],
    });
    expect(normalizeVietnameseDate("sáng thứ năm", thuCaptured)).toEqual({
      status: "ok",
      transactionDate: "2026-12-24",
      dateStatus: "exact",
      warnings: [],
    });

    // "tuần rồi" không kèm thứ vẫn phải là unknown
    expect(normalizeVietnameseDate("tuần rồi", satCaptured)).toEqual({
      status: "ok",
      transactionDate: null,
      dateStatus: "unknown",
      warnings: ["DATE_UNKNOWN"],
    });
  });

  it("chuẩn hóa các cụm hành động vừa xong (mới đóng, vừa mua...) về hôm nay", () => {
    const capturedAt = "2026-12-26T05:00:00.000Z";
    for (const expr of ["mới đóng", "vừa mua", "mới ăn"]) {
      expect(normalizeVietnameseDate(expr, capturedAt), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: "2026-12-26",
        dateStatus: "exact",
        warnings: [],
      });
    }
  });

  it("hỗ trợ đầy đủ phương ngữ thời gian Bắc - Trung - Nam ('bữa ni', 'hôm tê', 'bữa qua', 'qua', 'hồi tối', 'bữa hổm', 'ngày mốt')", () => {
    // 2026-12-26T03:00:00Z == 10:00 sáng giờ VN
    const morningVn = "2026-12-26T03:00:00.000Z";
    // 2026-12-26T14:00:00Z == 21:00 tối giờ VN
    const nightVn = "2026-12-26T14:00:00.000Z";

    for (const expr of [
      "bữa ni",
      "hôm ni",
      "sáng ni",
      "bữa nay",
      "sáng giờ",
      "trưa giờ",
      "chiều giờ",
      "khi sáng",
      "bây chừ",
    ]) {
      expect(normalizeVietnameseDate(expr, morningVn), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: "2026-12-26",
        dateStatus: "exact",
        warnings: [],
      });
    }

    for (const expr of ["bữa qua", "hồi qua", "hồi hôm", "khi hôm", "qua"]) {
      expect(normalizeVietnameseDate(expr, morningVn), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: "2026-12-25",
        dateStatus: "exact",
        warnings: [],
      });
    }

    for (const expr of ["hôm tê", "bữa tê", "bữa kia", "sáng bữa kia"]) {
      expect(normalizeVietnameseDate(expr, morningVn), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: "2026-12-24",
        dateStatus: "exact",
        warnings: [],
      });
    }

    // "hồi tối" nói lúc 10h sáng -> tối hôm qua (T-1); nói lúc 21h tối -> tối hôm nay (T)
    expect(normalizeVietnameseDate("hồi tối", morningVn)).toEqual({
      status: "ok",
      transactionDate: "2026-12-25",
      dateStatus: "exact",
      warnings: [],
    });
    expect(normalizeVietnameseDate("hồi tối", nightVn)).toEqual({
      status: "ok",
      transactionDate: "2026-12-26",
      dateStatus: "exact",
      warnings: [],
    });

    for (const expr of ["bữa hổm", "hổm rày"]) {
      expect(normalizeVietnameseDate(expr, morningVn), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: null,
        dateStatus: "unknown",
        warnings: ["DATE_UNKNOWN"],
      });
    }

    for (const expr of ["ngày mốt", "bữa mốt"]) {
      expect(normalizeVietnameseDate(expr, morningVn).status, `expr="${expr}"`).toBe(
        "future_blocked"
      );
    }

    // Cụm chỉ nêu tên tháng: trùng tháng hiện tại -> hôm nay (như "tháng này"); tháng trước -> unknown; tháng tương lai -> future_blocked
    expect(normalizeVietnameseDate("tháng mười hai", morningVn)).toEqual({
      status: "ok",
      transactionDate: "2026-12-26",
      dateStatus: "exact",
      warnings: [],
    });
    expect(normalizeVietnameseDate("tháng 11", morningVn)).toEqual({
      status: "ok",
      transactionDate: null,
      dateStatus: "unknown",
      warnings: ["DATE_UNKNOWN"],
    });
    expect(normalizeVietnameseDate("tháng 1 năm 2027", morningVn).status).toBe(
      "future_blocked"
    );

    // Chỉ nêu buổi trong ngày ("sáng", "buổi trưa", "ăn sáng") không kèm qua/mai -> hôm nay
    for (const expr of ["sáng", "buổi sáng", "ăn sáng", "trưa", "chiều", "tối"]) {
      expect(normalizeVietnameseDate(expr, morningVn), `expr="${expr}"`).toEqual({
        status: "ok",
        transactionDate: "2026-12-26",
        dateStatus: "exact",
        warnings: [],
      });
    }
  });
});

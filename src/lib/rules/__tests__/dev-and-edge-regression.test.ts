import { describe, expect, it } from "vitest";
import { normalizeVietnameseDate } from "@/lib/rules/date-normalizer";
import { normalizeVietnameseMoney } from "@/lib/rules/money-normalizer";

describe("dev & edge regression suite (0 Neurons offline)", () => {
  it("chuẩn hóa chính xác toàn bộ biểu thức tiền khó trong tập dev & edge", () => {
    const cases: Array<[string, number]> = [
      // Dev set
      ["bốn mươi lăm nghìn đồng", 45000],
      ["hai triệu năm trăm nghìn đồng", 2500000],
      ["ba hai ngàn", 32000],
      ["hai trăm rưỡi", 250000],
      ["một trăm mốt", 110000],
      ["một trăm rưỡi", 150000],
      ["một chai rưỡi lận", 1500000],
      ["hai củ tám rồi", 2800000],
      ["ba củ hai", 3200000],
      ["một xị hai", 120000],
      ["bốn chục cành", 40000],
      ["năm cành", 5000],
      // Edge set
      ["bốn mươi lăm nghìn rưỡi", 45500],
      ["một triệu hai trăm năm mươi ngàn đồng", 1250000],
      ["1.250.000đ", 1250000],
      ["nửa triệu", 500000],
      ["hai trăm mốt", 210000],
      ["ba chục ngàn", 30000],
      ["1 triệu 2", 1200000],
      ["hai triệu tư", 2400000],
      ["ba lăm cành", 35000],
      ["năm xị", 500000],
      ["bốn lít", 400000],
      ["ba củ rưỡi", 3500000],
      ["một chai tám", 1800000],
      ["35.000 vnd", 35000],
    ];

    for (const [raw, expected] of cases) {
      const res = normalizeVietnameseMoney(raw);
      expect(res.status, `raw="${raw}"`).toBe("ok");
      if (res.status === "ok") {
        expect(res.amountVnd, `raw="${raw}"`).toBe(expected);
      }
    }
  });

  it("nhận diện đúng các cụm ngày mơ hồ bổ sung từ tập dev (đầu tháng, giữa tháng, cuối tháng)", () => {
    const captured = "2026-12-26T05:00:00.000Z";
    for (const expr of [
      "đầu tháng",
      "giữa tháng",
      "cuối tháng",
      "đầu tuần",
      "cuối tuần trước",
      "tuần rồi",
      "tháng trước",
      "hôm bữa",
    ]) {
      const res = normalizeVietnameseDate(expr, captured);
      expect(res.status, `expr="${expr}"`).toBe("ok");
      if (res.status === "ok") {
        expect(res.dateStatus, `expr="${expr}"`).toBe("unknown");
        expect(res.transactionDate, `expr="${expr}"`).toBeNull();
      }
    }
  });

  it("không báo nhầm 'mấy' trong danh từ hoặc thời gian khi amount_raw rỗng, nhưng vẫn chặn 0đ/miễn phí", () => {
    expect(
      normalizeVietnameseMoney(
        null,
        "Sáng nay mua mấy hộp sữa tươi uống dần hết chín mươi lăm ngàn"
      )
    ).toEqual({ status: "empty" });
    expect(
      normalizeVietnameseMoney(
        null,
        "Mấy hôm trước bán sách cũ được một trăm hai mươi ngàn"
      )
    ).toEqual({ status: "empty" });
    expect(
      normalizeVietnameseMoney(null, "Hôm nay uống trà sữa miễn phí")
    ).toMatchObject({ status: "clarify", reasonCode: "MISSING_AMOUNT" });
    expect(normalizeVietnameseMoney("mấy xị", "Hôm qua nhậu hết mấy xị")).toMatchObject({
      status: "clarify",
      reasonCode: "AMBIGUOUS_SLANG",
    });
  });
});

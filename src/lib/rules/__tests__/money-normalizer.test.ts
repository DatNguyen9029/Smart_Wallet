import { describe, expect, it } from "vitest";
import {
  AMOUNT_RANGE_WARNING,
  normalizeVietnameseMoney,
} from "@/lib/rules/money-normalizer";

describe("money-normalizer (INV-02, LEXICON_VERSION v1.0)", () => {
  it("chuẩn hóa đúng số viết bằng chữ, viết tắt và số thập phân hàng nghìn", () => {
    const cases: Array<[string, number]> = [
      ["bốn lăm ngàn", 45000],
      ["bốn mươi lăm nghìn rưỡi", 45500],
      ["45k", 45000],
      ["1 triệu rưỡi", 1500000],
      ["1 triệu 2", 1200000],
      ["1,5tr", 1500000],
      ["hai trăm năm mươi ngàn", 250000],
      ["một triệu hai trăm năm mươi ngàn đồng", 1250000],
      ["1.250.000đ", 1250000],
      ["35.000 vnd", 35000],
      ["nửa triệu", 500000],
      ["hai trăm mốt", 210000],
      ["ba chục ngàn", 30000],
      ["hai triệu tư", 2400000],
    ];

    for (const [input, expected] of cases) {
      const result = normalizeVietnameseMoney(input);
      expect(result.status, `input="${input}"`).toBe("ok");
      if (result.status === "ok") {
        expect(result.amountVnd, `input="${input}"`).toBe(expected);
      }
    }
  });

  it("chuẩn hóa đúng từ lóng khi rõ ngữ cảnh tiền tệ", () => {
    const cases: Array<[string, number, string]> = [
      ["2 xị", 200000, "xị"],
      ["năm xị", 500000, "xị"],
      ["50 cành", 50000, "cành"],
      ["ba lăm cành", 35000, "cành"],
      ["bốn lít", 400000, "lít"],
      ["ba củ rưỡi", 3500000, "củ"],
      ["một chai tám", 1800000, "chai"],
    ];

    for (const [input, expected, slang] of cases) {
      const result = normalizeVietnameseMoney(input, `Mua đồ hết ${input}`);
      expect(result.status, `input="${input}"`).toBe("ok");
      if (result.status === "ok") {
        expect(result.amountVnd, `input="${input}"`).toBe(expected);
        expect(result.usedSlang).toBe(slang);
      }
    }
  });

  it("không đoán bừa từ lóng trùng đơn vị vật lý / từ định lượng mơ hồ", () => {
    const ambiguousCases: Array<[string, string]> = [
      ["2 lít", "Đổ 2 lít xăng cho xe máy hôm nay"],
      ["5 lít", "Mua 5 lít nước lọc mang về nhà trọ"],
      ["2 chai", "Mua 2 chai nước suối ở cổng trường"],
      ["3 củ", "Hôm qua mua 3 củ khoai lang ngoài chợ"],
      ["mấy xị", "Đi chơi tối qua hết mấy xị rồi"],
      ["vài trăm cành", "Mua cái tai nghe hết vài trăm cành"],
    ];

    for (const [amountRaw, transcript] of ambiguousCases) {
      const result = normalizeVietnameseMoney(amountRaw, transcript);
      expect(result.status, `transcript="${transcript}"`).toBe("clarify");
      if (result.status === "clarify") {
        expect(result.reasonCode).toBe("AMBIGUOUS_SLANG");
      }
    }
  });

  it("chặn số tiền bằng 0 hoặc miễn phí", () => {
    const result = normalizeVietnameseMoney(
      "không đồng",
      "Hôm nay nhận tài liệu miễn phí không đồng"
    );
    expect(result.status).toBe("clarify");
    if (result.status === "clarify") {
      expect(result.reasonCode).toBe("MISSING_AMOUNT");
    }
  });

  it("giữ nguyên giá trị nhưng gắn cảnh báo khi ngoài ngưỡng 1.000 – 10.000.000 VND", () => {
    const low = normalizeVietnameseMoney("năm trăm đồng");
    expect(low.status).toBe("ok");
    if (low.status === "ok") {
      expect(low.amountVnd).toBe(500);
      expect(low.warnings).toContain(AMOUNT_RANGE_WARNING);
    }

    const high = normalizeVietnameseMoney("hai mươi lăm triệu đồng");
    expect(high.status).toBe("ok");
    if (high.status === "ok") {
      expect(high.amountVnd).toBe(25000000);
      expect(high.warnings).toContain(AMOUNT_RANGE_WARNING);
    }
  });
});

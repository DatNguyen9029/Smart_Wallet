import { describe, expect, it } from "vitest";
import {
  AMOUNT_RANGE_WARNING,
  extractMoneyFromTranscript,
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

  it("giữ nguyên giá trị nhưng gắn cảnh báo khi ngoài ngưỡng 1.000 – 10.000.000 đ", () => {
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

  it("hỗ trợ phương ngữ Bắc - Trung - Nam ('ca', 'bạc', 'chục', 'chục rưỡi', 'hăm') và biến thể phát âm L2", () => {
    const regionalCases: Array<[string, string, number]> = [
      ["45 ca", "Đi làm về uống trà sữa 45 ca", 45000],
      ["năm mươi ca", "Đổ xăng năm mươi ca", 50000],
      ["năm chục bạc", "Hớt tóc hết năm chục bạc", 50000],
      ["hai trăm bạc", "Mua áo hết hai trăm bạc", 200000],
      ["50 ngàn bạc", "Ăn bún bò 50 ngàn bạc", 50000],
      ["chục ngàn", "Gởi xe chục ngàn", 10000],
      ["chục rưỡi", "Mua xôi sáng chục rưỡi", 15000],
      ["hai chục rưỡi", "Ăn bánh mì hai chục rưỡi", 25000],
      ["bốn chục", "Ăn phở hết bốn chục", 40000],
      ["hăm lăm ngàn", "Uống bạc xỉu hăm lăm ngàn", 25000],
      ["hăm mốt ngàn", "Mua rau hăm mốt ngàn", 21000],
      ["hai mưới nghìn", "Qua ăn cơm sườn hết hai mưới nghìn", 20000],
      ["hai chăm nghìn", "Mua thuốc hai chăm nghìn", 200000],
      ["ba chiệu rưởi", "Đóng tiền trọ ba chiệu rưởi", 3500000],
      ["lăm mươi nghìn", "Đổ xăng lăm mươi nghìn", 50000],
      ["hệt hai mưới nghìn", "Qua ăn cơm sượng hệt hai mưới nghìn", 20000],
      ["một chục bạc", "Gởi xe một chục bạc", 10000],
      ["giá 45 ngàn", "Ăn bún bò giá 45 ngàn", 45000],
      ["thu 500 ngàn", "Bán đồ cũ thu 500 ngàn", 500000],
      ["được hai triệu", "Nhận thưởng được hai triệu", 2000000],
      ["bốn mười lăm ngàn", "Ăn phở bốn mười lăm ngàn", 45000],
      ["hai mười nghìn", "Mua xôi hai mười nghìn", 20000],
      ["một trăm mười nghìn", "Mua sách một trăm mười nghìn", 110000],
      ["hai mưi nghàn", "Mua bánh mì hai mưi nghàn", 20000],
      ["hai chụt gưởi", "Ăn sáng hai chụt gưởi", 25000],
      ["hai chục gưỡi", "Ăn hủ tiếu hai chục gưỡi", 25000],
      ["ba sị", "Đi nhậu hết ba sị", 300000],
      ["bổn mươi ngàng", "Đổ xăng bổn mươi ngàng", 40000],
      ["bãy mươi nghìn", "Mua thuốc bãy mươi nghìn", 70000],
      ["chính mươi ngàn", "Xem phim hết chính mươi ngàn", 90000],
      ["hai mươi chính ngàn", "Mua vở hai mươi chính ngàn", 29000],
    ];

    for (const [amountRaw, transcript, expected] of regionalCases) {
      const res = normalizeVietnameseMoney(amountRaw, transcript);
      expect(res.status, `amountRaw="${amountRaw}"`).toBe("ok");
      if (res.status === "ok") {
        expect(res.amountVnd, `amountRaw="${amountRaw}"`).toBe(expected);
      }
    }

    // extractMoneyFromTranscript quét đúng trên transcript thô không bắt nhầm lượng từ danh từ
    expect(
      extractMoneyFromTranscript("Qua ăn cơm sượng hệt hai mưới ngàn").result
    ).toMatchObject({ status: "ok", amountVnd: 20000 });
    expect(
      extractMoneyFromTranscript("Ăn bún bò một tô với 2 cái bánh").result
    ).toEqual({ status: "empty" });
  });

  it("giữ chặt tính mơ hồ cho 'cỡ/tầm/khoảng' (INV-02), 'một chục trứng' và '2 ca nước/nhựa/trực'", () => {
    for (const [raw, text] of [
      ["tầm 50k", "Đổ xăng tầm 50k"],
      ["khoảng hai trăm ngàn", "Mua giày khoảng hai trăm ngàn"],
      ["cỡ 3 xị", "Đi nhậu cỡ 3 xị"],
      ["tầm bổn mươi nghàn", "Ăn sáng tầm bổn mươi nghàn"],
      ["2 ca", "Mua 2 ca nước mía mang về"],
      ["2 ca", "Mua 2 ca nhựa ở chợ"],
      ["2 ca", "Hôm qua trực 2 ca đêm"],
      ["2 sị", "Mua 2 sị rượu đế"],
      ["mấy sị", "Đi chơi hết mấy sị"],
    ] as const) {
      const res = normalizeVietnameseMoney(raw, text);
      expect(res.status, `text="${text}"`).toBe("clarify");
      if (res.status === "clarify") {
        expect(res.reasonCode).toBe("AMBIGUOUS_SLANG");
      }
    }

    const eggs = normalizeVietnameseMoney("một chục", "Mua một chục trứng gà ngoài chợ");
    expect(eggs.status).toBe("clarify");
    if (eggs.status === "clarify") {
      expect(eggs.reasonCode).toBe("MISSING_AMOUNT");
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  resolvePhoneticSuggestion,
  restoreVietnameseTranscript,
  validateSuggestedTranscript,
} from "@/lib/rules/phonetic-restorer";

describe("phonetic-restorer ('Ý bạn là: ...' + Dialect & Hallucination Guards)", () => {
  it("khôi phục chính xác câu mẫu 'Qua ăn cơm sượng hệt hai mưới nghìn' -> 'Qua ăn cơm sườn hết hai mươi nghìn'", () => {
    const raw = "Qua ăn cơm sượng hệt hai mưới nghìn";
    const res = restoreVietnameseTranscript(raw);
    expect(res.changed).toBe(true);
    expect(res.restored).toBe("Qua ăn cơm sườn hết hai mươi nghìn");
    expect(resolvePhoneticSuggestion(raw, null)).toBe(
      "Qua ăn cơm sườn hết hai mươi nghìn"
    );
  });

  it("khôi phục các lỗi âm vị/thanh điệu STT & phát âm L2 phổ biến trong chi tiêu", () => {
    const cases: Array<[string, string]> = [
      ["Đồ săng", "Đổ xăng"],
      ["Sáng nay đổ săng năm mươi ngàn", "Sáng nay đổ xăng năm mươi ngàn"],
      ["Mua thuốt cãm hai chăm nghìn", "Mua thuốc cảm hai trăm nghìn"],
      ["Đóng tiền chọ ba chiệu rưởi", "Đóng tiền trọ ba triệu rưỡi"],
      ["Mới lãnh lươn năm chiệu", "Mới lãnh lương năm triệu"],
      ["Sáng ăn phỡ hết ba mưới ngàng", "Sáng ăn phở hết ba mươi ngàn"],
      ["Đóng tiền điệng với tiền nược", "Đóng tiền điện với tiền nước"],
      ["Gữi xe năm nghìn", "Gửi xe năm nghìn"],
      ["Đổ xăng lăm mươi nghìn", "Đổ xăng năm mươi nghìn"],
      ["Gửi xe lăm nghìn", "Gửi xe năm nghìn"],
      ["Mua điện thoại hệt triệu rưởi", "Mua điện thoại hết triệu rưỡi"],
      ["Đi rửa se hai mươi nghìn", "Đi rửa xe hai mươi nghìn"],
    ];

    for (const [input, expected] of cases) {
      const res = restoreVietnameseTranscript(input);
      expect(res.changed, `input="${input}"`).toBe(true);
      expect(res.restored, `input="${input}"`).toBe(expected);
      expect(resolvePhoneticSuggestion(input, null), `input="${input}"`).toBe(
        expected
      );
    }
  });

  it("KHÔNG sửa từ 'chăm' khi không nằm trong cụm hàng trăm số tiền (vd: 'chăm chỉ')", () => {
    const res = restoreVietnameseTranscript("Hai chăm chỉ học tập");
    expect(res.changed).toBe(false);
    expect(res.restored).toBe("Hai chăm chỉ học tập");

    // Bảo toàn 'lăm' hợp lệ sau hàng chục và xử lý chuỗi rỗng / dấu câu an toàn
    expect(restoreVietnameseTranscript("Ăn xôi mười lăm nghìn").changed).toBe(false);
    expect(restoreVietnameseTranscript("Ăn phở bốn lăm nghìn").changed).toBe(false);
    expect(restoreVietnameseTranscript("   ").changed).toBe(false);
    expect(validateSuggestedTranscript("...", "Ăn phở")).toBeNull();
  });

  it("tôn trọng phương ngữ Bắc - Trung - Nam hợp lệ, tuyệt đối KHÔNG hiện 'Ý bạn là' khi LLM chỉ dịch phương ngữ (Q2)", () => {
    const validDialects: Array<[string, string]> = [
      [
        "Bữa ni ăn tô bún bò hết bốn chục bạc",
        "Hôm nay ăn bát bún bò hết bốn mươi nghìn",
      ],
      [
        "Hôm tê đi hớt tóc hết năm chục ngàn",
        "Hôm kia đi cắt tóc hết năm mươi nghìn",
      ],
      [
        "Sáng nay gởi xe hết năm ca",
        "Sáng nay gửi xe hết năm nghìn",
      ],
      [
        "Bữa qua mua dĩa cơm tấm ba lăm ngàn",
        "Hôm qua tôi mua đĩa cơm tấm ba mươi lăm nghìn đồng",
      ],
      [
        "Sáng nay ăn phở bốn nhăm nghìn.",
        "Sáng nay ăn phở bốn mươi lăm nghìn",
      ],
      [
        "Ăn phở 50k",
        "Ăn phở 50 nghìn",
      ],
      [
        "Gởi xe một chục bạc",
        "Gửi xe mười nghìn",
      ],
    ];

    for (const [raw, llmTranslation] of validDialects) {
      expect(restoreVietnameseTranscript(raw).changed, `raw="${raw}"`).toBe(
        false
      );
      expect(
        validateSuggestedTranscript(raw, llmTranslation),
        `raw="${raw}" vs "${llmTranslation}"`
      ).toBeNull();
      expect(
        resolvePhoneticSuggestion(raw, llmTranslation),
        `raw="${raw}"`
      ).toBeNull();
    }
  });

  it("chặn tuyệt đối Hallucination Guard khi gợi ý tự bịa số tiền hoặc đổi chữ số (INV-02)", () => {
    expect(
      validateSuggestedTranscript("Đổ xăng", "Đổ xăng 50 nghìn")
    ).toBeNull();
    expect(
      validateSuggestedTranscript("Sáng nay ăn phở bò", "Sáng nay ăn phở bò bốn lăm ngàn")
    ).toBeNull();
    expect(
      validateSuggestedTranscript("Ăn phở 45k", "Ăn phở 50k")
    ).toBeNull();
    // Chặn trường hợp câu gốc có lượng từ danh từ ('một tô') nhưng không có giá tiền, LLM bịa thêm số hoặc chữ
    expect(
      validateSuggestedTranscript("Ăn bún bò một tô", "Ăn bún bò một tô 45k")
    ).toBeNull();
    expect(
      validateSuggestedTranscript("Ăn bún bò một tô", "Ăn bún bò một tô năm chục")
    ).toBeNull();
    expect(
      validateSuggestedTranscript("Ăn phở 45k", "Ăn phở bốn lăm nghìn")
    ).toBeNull();
    // Vẫn cho phép sửa lỗi âm vị của câu thiếu tiền mà không bịa số
    expect(validateSuggestedTranscript("Đồ săng", "Đổ xăng")).toBe("Đổ xăng");
  });
});

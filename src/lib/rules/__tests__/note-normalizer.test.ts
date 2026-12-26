import { describe, expect, it } from "vitest";
import { normalizeTransactionNote } from "@/lib/rules/note-normalizer";

describe("note-normalizer (chuẩn hóa động từ lóng trong ghi chú)", () => {
  it("chuẩn hóa động từ lóng ăn uống sang 'Ăn ...'", () => {
    expect(normalizeTransactionNote("Đá phở")).toBe("Ăn phở");
    expect(normalizeTransactionNote("Đá tô phở sáng")).toBe("Ăn phở sáng");
    expect(normalizeTransactionNote("Chén dĩa cơm tấm")).toBe("Ăn cơm tấm");
    expect(normalizeTransactionNote("Xơi ổ bánh mì")).toBe("Ăn bánh mì");
    expect(normalizeTransactionNote("Xử tô bún bò")).toBe("Ăn bún bò");
    expect(normalizeTransactionNote("Húp tô hủ tiếu")).toBe("Ăn hủ tiếu");
  });

  it("chuẩn hóa động từ lóng đồ uống sang 'Uống ...' và 'cafe' -> 'cà phê'", () => {
    expect(normalizeTransactionNote("Quất ly cafe")).toBe("Uống cà phê");
    expect(normalizeTransactionNote("Đá ly trà sữa Highlands")).toBe(
      "Uống trà sữa Highlands"
    );
    expect(normalizeTransactionNote("Làm ly bạc xỉu")).toBe("Uống bạc xỉu");
  });

  it("chuẩn hóa động từ lóng mua sắm sang 'Mua ...'", () => {
    expect(normalizeTransactionNote("Múc đôi giày")).toBe("Mua đôi giày");
    expect(normalizeTransactionNote("Tậu tai nghe mới")).toBe("Mua tai nghe mới");
    expect(normalizeTransactionNote("Chốt đơn áo khoác")).toBe("Mua áo khoác");
    expect(normalizeTransactionNote("Hốt cái balo")).toBe("Mua cái balo");
  });

  it("không làm hỏng các cụm chuẩn hoặc từ 'đá' không phải tiếng lóng", () => {
    expect(normalizeTransactionNote("Uống trà đá")).toBe("Uống trà đá");
    expect(normalizeTransactionNote("Uống cà phê sữa đá")).toBe(
      "Uống cà phê sữa đá"
    );
    expect(normalizeTransactionNote("Đá banh với bạn")).toBe("Đá banh với bạn");
    expect(normalizeTransactionNote("Đóng tiền điện")).toBe("Đóng tiền điện");
    expect(normalizeTransactionNote("Làm việc nhóm")).toBe("Làm việc nhóm");
    expect(normalizeTransactionNote("   ")).toBe("");
  });
});

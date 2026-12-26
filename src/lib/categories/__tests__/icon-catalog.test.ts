import { describe, expect, it } from "vitest";
import {
  CATEGORY_ICON_ITEMS,
  CATEGORY_ICON_KEYS,
  isValidCategoryIconKey,
  resolveCategoryIconKey,
  sortCategoriesWithOrder,
  suggestCategoryIconFromName,
} from "@/lib/categories/icon-catalog";

describe("icon-catalog", () => {
  it("chứa đủ 34 icon duy nhất khớp khóa và metadata", () => {
    expect(CATEGORY_ICON_KEYS.length).toBe(34);
    expect(CATEGORY_ICON_ITEMS.length).toBe(CATEGORY_ICON_KEYS.length);
    expect(new Set(CATEGORY_ICON_KEYS).size).toBe(CATEGORY_ICON_KEYS.length);
    expect(isValidCategoryIconKey("utensils")).toBe(true);
    expect(isValidCategoryIconKey("not-an-icon")).toBe(false);
  });

  it("ánh xạ chính xác 12 danh mục mặc định tiếng Việt", () => {
    expect(resolveCategoryIconKey(null, "Ăn uống", "expense")).toBe("utensils");
    expect(resolveCategoryIconKey(null, "Di chuyển", "expense")).toBe("car");
    expect(resolveCategoryIconKey(null, "Mua sắm", "expense")).toBe("shopping-bag");
    expect(resolveCategoryIconKey(null, "Hóa đơn & Tiện ích", "expense")).toBe("zap");
    expect(resolveCategoryIconKey(null, "Nhà ở & Sinh hoạt", "expense")).toBe("home");
    expect(resolveCategoryIconKey(null, "Sức khỏe", "expense")).toBe("heart-pulse");
    expect(resolveCategoryIconKey(null, "Học tập", "expense")).toBe("graduation-cap");
    expect(resolveCategoryIconKey(null, "Giải trí", "expense")).toBe("film");
    expect(resolveCategoryIconKey(null, "Chi khác", "expense")).toBe("wallet");
    expect(resolveCategoryIconKey(null, "Lương & Trợ cấp", "income")).toBe("banknote");
    expect(resolveCategoryIconKey(null, "Thưởng & Quà tặng", "income")).toBe("gift");
    expect(resolveCategoryIconKey(null, "Thu khác", "income")).toBe("piggy-bank");
  });

  it("ưu tiên icon lưu trong DB và gợi ý theo tên danh mục mới", () => {
    expect(resolveCategoryIconKey("paw-print", "Ăn uống", "expense")).toBe("paw-print");
    expect(resolveCategoryIconKey("invalid-key", "Ăn uống", "expense")).toBe("utensils");
    expect(suggestCategoryIconFromName("Nuôi mèo cưng", "expense")).toBe("paw-print");
    expect(suggestCategoryIconFromName("Tiền freelance tối", "income")).toBe("briefcase");
    expect(suggestCategoryIconFromName("Mục bí ẩn", "income")).toBe("coins");
  });

  it("sắp xếp danh mục ưu tiên thứ tự cá nhân và fallback mặc định", () => {
    const items = [
      { id: "c1", name: "Ăn uống", type: "expense" as const, is_default: true },
      { id: "c2", name: "Di chuyển", type: "expense" as const, is_default: true },
      { id: "c3", name: "Thú cưng", type: "expense" as const, is_default: false },
    ];
    const sorted = sortCategoriesWithOrder(items, { c3: 0, c2: 1, c1: 2 });
    expect(sorted.map((x) => x.id)).toEqual(["c3", "c2", "c1"]);

    const partial = sortCategoriesWithOrder(items, { c2: 0 });
    expect(partial.map((x) => x.id)).toEqual(["c2", "c1", "c3"]);
  });
});

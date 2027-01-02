import { describe, expect, it } from "vitest";
import {
  filterAndGroupCategories,
  normalizeViSearch,
  resolveCategoryForTypeFilter,
  type FilterableCategory,
} from "@/lib/categories/filter-categories";

const SAMPLE_CATEGORIES: FilterableCategory[] = [
  { id: "c1", name: "Ăn uống", type: "expense", icon: "utensils" },
  { id: "c2", name: "Di chuyển", type: "expense", icon: "car" },
  { id: "c3", name: "Mua sắm", type: "expense", icon: "shopping-bag" },
  { id: "c4", name: "Hóa đơn & Tiện ích", type: "expense", icon: "zap" },
  { id: "c5", name: "Giải trí", type: "expense", icon: "film" },
  { id: "c6", name: "Sức khỏe", type: "expense", icon: "heart-pulse" },
  { id: "c7", name: "Giáo dục", type: "expense", icon: "graduation-cap" },
  { id: "c8", name: "Lương", type: "income", icon: "banknote" },
  { id: "c9", name: "Thưởng", type: "income", icon: "gift" },
  { id: "c10", name: "Đầu tư", type: "income", icon: "trending-up" },
];

describe("normalizeViSearch", () => {
  it("chuẩn hóa chữ hoa, dấu tiếng Việt và chữ đ/Đ", () => {
    expect(normalizeViSearch("  Ăn   Uống ")).toBe("an uong");
    expect(normalizeViSearch("Đầu tư")).toBe("dau tu");
    expect(normalizeViSearch("Hóa đơn")).toBe("hoa don");
  });
});

describe("filterAndGroupCategories", () => {
  it("gom đầy đủ 2 nhóm Chi tiêu và Thu nhập khi typeFilter là all", () => {
    const res = filterAndGroupCategories(SAMPLE_CATEGORIES, "all", "");
    expect(res.visible).toHaveLength(10);
    expect(res.expense).toHaveLength(7);
    expect(res.income).toHaveLength(3);
    expect(res.showSearch).toBe(true);
  });

  it("chỉ hiển thị nhóm tương ứng và tự ẩn ô tìm kiếm khi <= 8 mục", () => {
    const expenseRes = filterAndGroupCategories(
      SAMPLE_CATEGORIES,
      "expense",
      ""
    );
    expect(expenseRes.expense).toHaveLength(7);
    expect(expenseRes.income).toHaveLength(0);
    expect(expenseRes.showSearch).toBe(false);

    const incomeRes = filterAndGroupCategories(
      SAMPLE_CATEGORIES,
      "income",
      ""
    );
    expect(incomeRes.expense).toHaveLength(0);
    expect(incomeRes.income).toHaveLength(3);
    expect(incomeRes.showSearch).toBe(false);
  });

  it("tìm nhanh không phân biệt dấu tiếng Việt", () => {
    const res = filterAndGroupCategories(SAMPLE_CATEGORIES, "all", "an uong");
    expect(res.matched.map((c) => c.id)).toEqual(["c1"]);
    expect(res.expense).toHaveLength(1);
    expect(res.income).toHaveLength(0);

    const resD = filterAndGroupCategories(SAMPLE_CATEGORIES, "all", "dau tu");
    expect(resD.matched.map((c) => c.id)).toEqual(["c10"]);
    expect(resD.income).toHaveLength(1);
  });
});

describe("resolveCategoryForTypeFilter", () => {
  it("giữ nguyên danh mục nếu khớp loại hoặc đang chọn all", () => {
    expect(
      resolveCategoryForTypeFilter(SAMPLE_CATEGORIES, "c1", "expense")
    ).toBe("c1");
    expect(
      resolveCategoryForTypeFilter(SAMPLE_CATEGORIES, "c8", "all")
    ).toBe("c8");
    expect(
      resolveCategoryForTypeFilter(SAMPLE_CATEGORIES, "all", "income")
    ).toBe("all");
  });

  it("đặt lại về all khi chuyển sang loại giao dịch lệch với danh mục đang chọn", () => {
    expect(
      resolveCategoryForTypeFilter(SAMPLE_CATEGORIES, "c8", "expense")
    ).toBe("all");
    expect(
      resolveCategoryForTypeFilter(SAMPLE_CATEGORIES, "c1", "income")
    ).toBe("all");
  });
});

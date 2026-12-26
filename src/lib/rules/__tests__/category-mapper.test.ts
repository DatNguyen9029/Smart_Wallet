import { describe, expect, it } from "vitest";
import {
  matchVietnameseWordBoundary,
  resolveCategory,
  type CategoryMappingRule,
  type WhitelistCategory,
} from "@/lib/rules/category-mapper";

const CATEGORIES: WhitelistCategory[] = [
  { id: "c-food", name: "Ăn uống", type: "expense" },
  { id: "c-move", name: "Di chuyển", type: "expense" },
  { id: "c-shop", name: "Mua sắm", type: "expense" },
  { id: "c-home", name: "Nhà ở & Sinh hoạt", type: "expense" },
  { id: "c-study", name: "Học tập", type: "expense" },
  { id: "c-fun", name: "Giải trí", type: "expense" },
  { id: "c-other", name: "Chi khác", type: "expense" },
];

const MAPPINGS: CategoryMappingRule[] = [
  { id: "m1", matchType: "merchant", pattern: "GrabFood", categoryId: "c-food" },
  { id: "m2", matchType: "merchant", pattern: "Shopee", categoryId: "c-shop" },
  { id: "m3", matchType: "merchant", pattern: "Highlands", categoryId: "c-food" },
  { id: "k1", matchType: "keyword", pattern: "xe", categoryId: "c-move" },
  { id: "k2", matchType: "keyword", pattern: "ăn", categoryId: "c-food" },
  { id: "k3", matchType: "keyword", pattern: "xem phim", categoryId: "c-fun" },
  { id: "k4", matchType: "keyword", pattern: "khăn giấy", categoryId: "c-home" },
  { id: "k5", matchType: "keyword", pattern: "cà phê", categoryId: "c-food" },
  { id: "k6", matchType: "keyword", pattern: "sách", categoryId: "c-study" },
];

describe("category-mapper (D-10)", () => {
  it("khớp đúng ranh giới từ tiếng Việt có dấu", () => {
    expect(matchVietnameseWordBoundary("đi xem phim tối nay", "xe")).toBe(false);
    expect(matchVietnameseWordBoundary("mua khăn giấy ướt", "ăn")).toBe(false);
    expect(matchVietnameseWordBoundary("đặt GrabFood giao cơm", "Grab")).toBe(false);
    expect(matchVietnameseWordBoundary("đặt GrabFood giao cơm", "GrabFood")).toBe(true);
    expect(matchVietnameseWordBoundary("ăn phở bò", "ăn")).toBe(true);
  });

  it("ưu tiên merchant trước keyword khi không xung đột merchant", () => {
    const res = resolveCategory({
      transcript: "Mua giáo trình trên Shopee hết một trăm sáu mươi ngàn",
      merchant: "Shopee",
      keyword: "giáo trình",
      llmCategoryName: "Học tập",
      transactionType: "expense",
      allowedCategories: CATEGORIES,
      mappings: MAPPINGS,
    });
    expect(res.categoryId).toBe("c-shop");
    expect(res.categorySource).toBe("merchant_mapping");
    expect(res.mappingConflict).toBe(false);
  });

  it("gắn cờ xung đột khi 2 keyword cùng ưu tiên trỏ đến 2 danh mục khác nhau", () => {
    const res = resolveCategory({
      transcript: "Mua sách và uống cà phê hết 120k",
      merchant: null,
      keyword: "sách",
      llmCategoryName: "Học tập",
      transactionType: "expense",
      allowedCategories: CATEGORIES,
      mappings: MAPPINGS,
    });
    expect(res.mappingConflict).toBe(true);
    expect(res.conflictCandidates.length).toBeGreaterThanOrEqual(2);
    const ids = res.conflictCandidates.map((c) => c.categoryId);
    expect(ids).toContain("c-study");
    expect(ids).toContain("c-food");
  });

  it("chặn danh mục ngoài whitelist của LLM và fallback về Chi khác", () => {
    const res = resolveCategory({
      transcript: "Chi một khoản đặc biệt 50k",
      merchant: null,
      keyword: null,
      llmCategoryName: "Đầu tư Crypto",
      transactionType: "expense",
      allowedCategories: CATEGORIES,
      mappings: MAPPINGS,
    });
    expect(res.categoryId).toBe("c-other");
    expect(res.categorySource).toBe("fallback_other");
  });

  it("loại bỏ keyword ngắn bị bao hàm trọn vẹn trong cụm từ ghép dài hơn (nồi cơm điện > cơm)", () => {
    const res = resolveCategory({
      transcript: "Tháng trước tôi mua cái nồi cơm điện hết sáu trăm ngàn",
      merchant: null,
      keyword: "nồi cơm điện",
      llmCategoryName: "Nhà ở & Sinh hoạt",
      transactionType: "expense",
      allowedCategories: CATEGORIES,
      mappings: [
        { id: "kc", matchType: "keyword", pattern: "cơm", categoryId: "c-food" },
        { id: "kh", matchType: "keyword", pattern: "nồi cơm điện", categoryId: "c-home" },
      ],
    });
    expect(res.categoryId).toBe("c-home");
    expect(res.categorySource).toBe("keyword_mapping");
    expect(res.mappingConflict).toBe(false);
    expect(res.conflictCandidates).toEqual([]);
  });
});

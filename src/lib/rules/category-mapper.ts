/**
 * Ánh xạ danh mục xác định (D-10):
 * - Ưu tiên `merchant` trước `keyword`.
 * - Khớp theo ranh giới từ tiếng Việt hỗ trợ Unicode (\p{L}\p{N}) — tránh "xe" khớp "xem", "ăn" khớp "khăn".
 * - Nhiều mapping cùng độ ưu tiên trỏ đến ≥ 2 danh mục khác nhau -> gắn cờ xung đột (`mappingConflict = true`).
 * - KHÔNG bao giờ thay đổi số tiền, ngày hay loại giao dịch.
 */

export type CategorySource =
  | "merchant_mapping"
  | "keyword_mapping"
  | "llm_suggestion"
  | "fallback_other";

export interface WhitelistCategory {
  id: string;
  name: string;
  type: "expense" | "income";
}

export interface CategoryMappingRule {
  id: string;
  matchType: "merchant" | "keyword";
  pattern: string;
  categoryId: string;
}

export interface ConflictCandidate {
  categoryId: string;
  categoryName: string;
  matchedPattern: string;
  matchType: "merchant" | "keyword";
}

export interface ResolveCategoryInput {
  transcript: string;
  merchant: string | null;
  keyword: string | null;
  llmCategoryName: string | null;
  transactionType: "expense" | "income";
  allowedCategories: WhitelistCategory[];
  mappings: CategoryMappingRule[];
}

export interface ResolveCategoryResult {
  categoryId: string | null;
  categoryName: string | null;
  categorySource: CategorySource;
  mappingConflict: boolean;
  conflictCandidates: ConflictCandidate[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Khớp pattern theo ranh giới từ tiếng Việt có dấu (dùng Unicode property escapes).
 */
export function matchVietnameseWordBoundary(
  text: string,
  pattern: string
): boolean {
  const cleanText = text.trim();
  const cleanPattern = pattern.trim();
  if (!cleanText || !cleanPattern) {
    return false;
  }

  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(cleanPattern)}(?![\\p{L}\\p{N}])`,
    "iu"
  );
  return regex.test(cleanText);
}

function findMatchesInTier(
  tierRules: CategoryMappingRule[],
  categoryMap: Map<string, WhitelistCategory>,
  texts: string[]
): ConflictCandidate[] {
  const byCategoryId = new Map<string, ConflictCandidate>();

  for (const rule of tierRules) {
    const category = categoryMap.get(rule.categoryId);
    if (!category) continue;

    const matched = texts.some((t) =>
      matchVietnameseWordBoundary(t, rule.pattern)
    );
    if (!matched) continue;

    const existing = byCategoryId.get(category.id);
    // Giữ pattern dài/cụ thể hơn nếu cùng danh mục
    if (
      !existing ||
      rule.pattern.length > existing.matchedPattern.length
    ) {
      byCategoryId.set(category.id, {
        categoryId: category.id,
        categoryName: category.name,
        matchedPattern: rule.pattern,
        matchType: rule.matchType,
      });
    }
  }

  const candidates = Array.from(byCategoryId.values());
  if (candidates.length <= 1) {
    return candidates;
  }

  // Khử trùng từ ghép (longest-match subsumption): loại bỏ ứng viên có pattern ngắn hơn
  // nếu MỌI lần xuất hiện của nó đều nằm trọn bên trong một pattern dài hơn cùng tầng
  // (ví dụ "nồi cơm điện" bao hàm "cơm", "GrabFood" bao hàm "Grab").
  const allMatchedPatterns = candidates.map((c) => c.matchedPattern.trim());
  const nonSubsumed = candidates.filter((cand) => {
    const shortPat = cand.matchedPattern.trim();
    const longerPatterns = allMatchedPatterns.filter(
      (lp) =>
        lp.length > shortPat.length &&
        matchVietnameseWordBoundary(lp, shortPat)
    );
    if (longerPatterns.length === 0) {
      return true;
    }
    const sortedLonger = [...longerPatterns].sort((a, b) => b.length - a.length);
    return texts.some((t) => {
      let stripped = t;
      for (const lp of sortedLonger) {
        const re = new RegExp(
          `(?<![\\p{L}\\p{N}])${escapeRegex(lp)}(?![\\p{L}\\p{N}])`,
          "giu"
        );
        stripped = stripped.replace(re, " ");
      }
      return matchVietnameseWordBoundary(stripped, shortPat);
    });
  });

  return nonSubsumed.length > 0 ? nonSubsumed : candidates;
}

export function resolveCategory(
  input: ResolveCategoryInput
): ResolveCategoryResult {
  const typedCategories = input.allowedCategories.filter(
    (c) => c.type === input.transactionType
  );
  const categoryMap = new Map(typedCategories.map((c) => [c.id, c]));

  const merchantTexts = [input.merchant ?? "", input.transcript].filter(Boolean);
  const keywordTexts = [input.keyword ?? "", input.transcript].filter(Boolean);

  // 1. Ưu tiên MERCHANT trước KEYWORD (D-10)
  const merchantRules = input.mappings.filter(
    (m) => m.matchType === "merchant" && categoryMap.has(m.categoryId)
  );
  const merchantMatches = findMatchesInTier(
    merchantRules,
    categoryMap,
    merchantTexts
  );

  // Khử trùng "GrabFood" với "Grab": nếu pattern dài chứa hoàn toàn pattern ngắn (vd "GrabFood" vs "Grab")
  // thì giữ lại match có pattern không phải là tiền tố liền của pattern dài hơn trong merchant text.
  if (merchantMatches.length > 0) {
    if (merchantMatches.length === 1) {
      return {
        categoryId: merchantMatches[0].categoryId,
        categoryName: merchantMatches[0].categoryName,
        categorySource: "merchant_mapping",
        mappingConflict: false,
        conflictCandidates: [],
      };
    }
    return {
      categoryId: merchantMatches[0].categoryId,
      categoryName: merchantMatches[0].categoryName,
      categorySource: "merchant_mapping",
      mappingConflict: true,
      conflictCandidates: merchantMatches,
    };
  }

  // 2. Xét KEYWORD
  const keywordRules = input.mappings.filter(
    (m) => m.matchType === "keyword" && categoryMap.has(m.categoryId)
  );
  const keywordMatches = findMatchesInTier(
    keywordRules,
    categoryMap,
    keywordTexts
  );

  if (keywordMatches.length === 1) {
    return {
      categoryId: keywordMatches[0].categoryId,
      categoryName: keywordMatches[0].categoryName,
      categorySource: "keyword_mapping",
      mappingConflict: false,
      conflictCandidates: [],
    };
  }

  if (keywordMatches.length >= 2) {
    return {
      categoryId: keywordMatches[0].categoryId,
      categoryName: keywordMatches[0].categoryName,
      categorySource: "keyword_mapping",
      mappingConflict: true,
      conflictCandidates: keywordMatches,
    };
  }

  // 3. Whitelist validation cho đề xuất từ LLM
  if (input.llmCategoryName) {
    const normalizedLlm = input.llmCategoryName.trim().toLowerCase();
    const matchedCat = typedCategories.find(
      (c) => c.name.trim().toLowerCase() === normalizedLlm
    );
    if (matchedCat) {
      return {
        categoryId: matchedCat.id,
        categoryName: matchedCat.name,
        categorySource: "llm_suggestion",
        mappingConflict: false,
        conflictCandidates: [],
      };
    }
  }

  // 4. Fallback về "Chi khác" / "Thu khác"
  const fallbackName =
    input.transactionType === "expense" ? "Chi khác" : "Thu khác";
  const fallbackCat =
    typedCategories.find(
      (c) => c.name.trim().toLowerCase() === fallbackName.toLowerCase()
    ) ??
    typedCategories[0] ??
    null;

  return {
    categoryId: fallbackCat?.id ?? null,
    categoryName: fallbackCat?.name ?? null,
    categorySource: "fallback_other",
    mappingConflict: false,
    conflictCandidates: [],
  };
}

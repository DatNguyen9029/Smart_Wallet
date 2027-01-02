/**
 * Ánh xạ danh mục xác định (D-10):
 * - Ưu tiên `merchant` trước `keyword`.
 * - Khớp theo ranh giới từ tiếng Việt hỗ trợ Unicode (\p{L}\p{N}) — tránh "xe" khớp "xem", "ăn" khớp "khăn".
 * - Phát hiện xung đột cả cùng tầng (merchant-merchant, keyword-keyword) lẫn liên tầng (merchant chung vs mặt hàng cụ thể,
 *   ví dụ Shopee + giáo trình, Circle K + đổ xăng, Bách Hóa Xanh + bánh mì), đồng thời tham vấn `llmCategoryName` và độ dài
 *   cụm khớp để triệt tiêu thiên lệch thứ tự chèn SQL ("Ăn uống" đứng đầu).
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
  note?: string | null;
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

function stripMatchedPatterns(texts: string[], patterns: string[]): string[] {
  if (patterns.length === 0) return texts;
  const sorted = [...patterns]
    .map((p) => p.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return texts;

  return texts.map((t) => {
    let stripped = t;
    for (const pat of sorted) {
      const re = new RegExp(
        `(?<![\\p{L}\\p{N}])${escapeRegex(pat)}(?![\\p{L}\\p{N}])`,
        "giu"
      );
      stripped = stripped.replace(re, " ");
    }
    return stripped;
  });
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
      rule.pattern.trim().length > existing.matchedPattern.trim().length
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
  // (ví dụ "nồi cơm điện" bao hàm "cơm", "xăng đan" bao hàm "xăng").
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
    const strippedTexts = stripMatchedPatterns(texts, longerPatterns);
    return strippedTexts.some((st) =>
      matchVietnameseWordBoundary(st, shortPat)
    );
  });

  return nonSubsumed.length > 0 ? nonSubsumed : candidates;
}

function pickBestConflictCandidate(
  candidates: ConflictCandidate[],
  llmCategoryName: string | null
): ConflictCandidate {
  if (llmCategoryName && llmCategoryName.trim()) {
    const normalizedLlm = llmCategoryName.trim().toLowerCase();
    const llmMatched = candidates.find(
      (c) => c.categoryName.trim().toLowerCase() === normalizedLlm
    );
    if (llmMatched) {
      return llmMatched;
    }
  }

  // Nếu LLM không khớp ứng viên nào: ưu tiên merchant trước keyword (D-10),
  // sau đó ưu tiên cụm từ khóa dài/đặc thù hơn để tránh phụ thuộc thứ tự chèn SQL.
  const sorted = [...candidates].sort((a, b) => {
    if (a.matchType !== b.matchType) {
      return a.matchType === "merchant" ? -1 : 1;
    }
    return b.matchedPattern.trim().length - a.matchedPattern.trim().length;
  });

  return sorted[0];
}

export function resolveCategory(
  input: ResolveCategoryInput
): ResolveCategoryResult {
  const typedCategories = input.allowedCategories.filter(
    (c) => c.type === input.transactionType
  );
  const categoryMap = new Map(typedCategories.map((c) => [c.id, c]));

  const merchantTexts = [input.merchant ?? "", input.transcript].filter(Boolean);
  const keywordTexts = [
    input.keyword ?? "",
    input.note ?? "",
    input.transcript,
  ].filter(Boolean);

  // 1. Khớp cả tầng MERCHANT và tầng KEYWORD
  const merchantRules = input.mappings.filter(
    (m) => m.matchType === "merchant" && categoryMap.has(m.categoryId)
  );
  const merchantMatches = findMatchesInTier(
    merchantRules,
    categoryMap,
    merchantTexts
  );

  const keywordRules = input.mappings.filter(
    (m) => m.matchType === "keyword" && categoryMap.has(m.categoryId)
  );
  const keywordMatches = findMatchesInTier(
    keywordRules,
    categoryMap,
    keywordTexts
  );

  if (merchantMatches.length > 0) {
    // Loại bỏ keyword chỉ nằm bên trong chính tên thương hiệu merchant đã khớp
    const merchantPatterns = merchantMatches.map((m) => m.matchedPattern);
    const textsWithoutMerchants = stripMatchedPatterns(
      keywordTexts,
      merchantPatterns
    );
    const independentKeywordMatches = keywordMatches.filter((kw) =>
      textsWithoutMerchants.some((t) =>
        matchVietnameseWordBoundary(t, kw.matchedPattern)
      )
    );

    const mergedByCategory = new Map<string, ConflictCandidate>();
    for (const m of merchantMatches) {
      mergedByCategory.set(m.categoryId, m);
    }
    for (const kw of independentKeywordMatches) {
      if (!mergedByCategory.has(kw.categoryId)) {
        mergedByCategory.set(kw.categoryId, kw);
      }
    }

    const combinedCandidates = Array.from(mergedByCategory.values());
    if (combinedCandidates.length === 1) {
      return {
        categoryId: combinedCandidates[0].categoryId,
        categoryName: combinedCandidates[0].categoryName,
        categorySource: "merchant_mapping",
        mappingConflict: false,
        conflictCandidates: [],
      };
    }

    const winner = pickBestConflictCandidate(
      combinedCandidates,
      input.llmCategoryName
    );
    return {
      categoryId: winner.categoryId,
      categoryName: winner.categoryName,
      categorySource:
        winner.matchType === "merchant"
          ? "merchant_mapping"
          : "keyword_mapping",
      mappingConflict: true,
      conflictCandidates: combinedCandidates,
    };
  }

  // 2. Xét KEYWORD khi không có merchant khớp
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
    const winner = pickBestConflictCandidate(
      keywordMatches,
      input.llmCategoryName
    );
    return {
      categoryId: winner.categoryId,
      categoryName: winner.categoryName,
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

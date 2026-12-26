/**
 * Chuẩn hóa ghi chú giao dịch tiếng Việt từ động từ khẩu ngữ/tiếng lóng sang cách diễn đạt tự nhiên.
 * Ví dụ:
 *   - "Đá phở" / "Đá tô phở"      -> "Ăn phở"
 *   - "Quất ly cafe"              -> "Uống cà phê"
 *   - "Chén dĩa cơm tấm"          -> "Ăn cơm tấm"
 *   - "Xơi ổ bánh mì"             -> "Ăn bánh mì"
 *   - "Múc đôi giày"              -> "Mua đôi giày"
 * Bảo vệ tuyệt đối các cụm không phải tiếng lóng: "trà đá", "cà phê sữa đá", "đá banh", "đá bóng", "đá cầu".
 */

const PROTECTED_START_PHRASES = [
  "đá banh",
  "đá bóng",
  "đá cầu",
  "đá phạt",
  "đá giải",
  "làm việc",
  "làm thêm",
  "làm hồ sơ",
  "làm giấy tờ",
  "làm căn cước",
  "làm tóc",
  "làm răng",
  "làm móng",
  "làm nail",
] as const;

const CONSUME_SLANG_VERBS = [
  "đá",
  "quất",
  "xử",
  "chén",
  "xơi",
  "húp",
  "chiến",
  "làm",
] as const;

const STRICT_FOOD_VERBS = new Set(["chén", "xơi", "húp"]);
const GENERAL_SPEND_VERBS = new Set(["quất", "xử"]);

const PURCHASE_SLANG_VERBS = [
  "chốt đơn",
  "chốt",
  "múc",
  "hốt",
  "tậu",
  "rinh",
] as const;

const LEADING_CLASSIFIERS = [
  "tô",
  "bát",
  "dĩa",
  "đĩa",
  "ổ",
  "suất",
  "phần",
  "ly",
  "cốc",
  "chai",
  "lon",
  "cái",
] as const;

const DRINK_KEYWORDS = [
  "cà phê",
  "trà sữa",
  "bạc xỉu",
  "sinh tố",
  "sữa tươi",
  "trà",
  "nước",
  "bia",
  "rượu",
  "cacao",
  "matcha",
  "latte",
  "soda",
  "ép",
  "ly",
  "cốc",
] as const;

const FOOD_KEYWORDS = [
  "hủ tiếu",
  "bánh mì",
  "bánh",
  "hải sản",
  "ăn vặt",
  "buffet",
  "nhậu",
  "phở",
  "bún",
  "cơm",
  "xôi",
  "mì",
  "miến",
  "cháo",
  "lẩu",
  "nướng",
  "gà",
  "vịt",
  "ốc",
  "nem",
  "gỏi",
  "chả",
  "thịt",
  "cá",
  "tô",
  "bát",
  "dĩa",
  "đĩa",
  "ổ",
] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasVietnamesePhrase(text: string, phrase: string): boolean {
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(phrase)}(?![\\p{L}\\p{N}])`,
    "iu"
  );
  return regex.test(text);
}

function capitalizeFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function normalizeCafeSpelling(text: string): string {
  return text.replace(
    /(?<![\p{L}\p{N}])(cafe|càfe|cf)(?![\p{L}\p{N}])/giu,
    "cà phê"
  );
}

function matchLeadingVerb(
  text: string,
  verbs: readonly string[]
): { verb: string; rest: string } | null {
  for (const verb of verbs) {
    const regex = new RegExp(
      `^${escapeRegex(verb)}(?=[\\s]+)(.+)$`,
      "iu"
    );
    const match = text.match(regex);
    if (match && match[1]?.trim()) {
      return {
        verb: verb.toLowerCase(),
        rest: match[1].trim(),
      };
    }
  }
  return null;
}

function stripOptionalClassifier(rest: string): string {
  for (const cls of LEADING_CLASSIFIERS) {
    const regex = new RegExp(`^${escapeRegex(cls)}\\s+(.+)$`, "iu");
    const match = rest.match(regex);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
  }
  return rest;
}

/**
 * Chuẩn hóa ghi chú giao dịch tiếng Việt (giới hạn <= 300 ký tự).
 */
export function normalizeTransactionNote(rawNote: string): string {
  const cleaned = rawNote.trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return "";
  }

  const lower = cleaned.toLowerCase();

  // Bảo vệ các cụm cố định không phải tiếng lóng ăn uống/mua sắm
  for (const phrase of PROTECTED_START_PHRASES) {
    if (lower === phrase || lower.startsWith(`${phrase} `)) {
      return capitalizeFirst(cleaned).slice(0, 300);
    }
  }

  // 1. Nhóm động từ khẩu ngữ mua sắm: múc, hốt, tậu, rinh, chốt đơn, chốt
  const purchaseMatch = matchLeadingVerb(cleaned, PURCHASE_SLANG_VERBS);
  if (purchaseMatch) {
    const normalizedRest = normalizeCafeSpelling(purchaseMatch.rest);
    return capitalizeFirst(`Mua ${normalizedRest}`).slice(0, 300);
  }

  // 2. Nhóm động từ khẩu ngữ ăn uống / chi tiêu: đá, quất, xử, chén, xơi, húp, chiến, làm
  const consumeMatch = matchLeadingVerb(cleaned, CONSUME_SLANG_VERBS);
  if (consumeMatch) {
    const restWithCoffee = normalizeCafeSpelling(consumeMatch.rest);
    const isDrink = DRINK_KEYWORDS.some((kw) =>
      hasVietnamesePhrase(restWithCoffee, kw)
    );
    const isFood = FOOD_KEYWORDS.some((kw) =>
      hasVietnamesePhrase(restWithCoffee, kw)
    );

    if (isDrink) {
      const stripped = stripOptionalClassifier(restWithCoffee);
      return capitalizeFirst(`Uống ${stripped}`).slice(0, 300);
    }

    if (isFood || STRICT_FOOD_VERBS.has(consumeMatch.verb)) {
      const stripped = stripOptionalClassifier(restWithCoffee);
      return capitalizeFirst(`Ăn ${stripped}`).slice(0, 300);
    }

    if (GENERAL_SPEND_VERBS.has(consumeMatch.verb)) {
      return capitalizeFirst(`Mua ${restWithCoffee}`).slice(0, 300);
    }
  }

  // Không khớp động từ lóng đầu câu -> giữ nguyên an toàn (vẫn chuẩn hóa chữ hoa đầu)
  return capitalizeFirst(cleaned).slice(0, 300);
}

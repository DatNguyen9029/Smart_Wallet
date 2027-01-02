import lexiconData from "../../../config/lexicon_v1.json" with { type: "json" };

/**
 * Chuẩn hóa số tiền và từ lóng tiếng Việt xác định (INV-02, LEXICON_VERSION = v1.0).
 * Nguồn chân lý duy nhất dùng cho backend runtime, unit test và ablation B0–B3.
 * Hỗ trợ phương ngữ Bắc - Trung - Nam ("nghìn"/"ngàn", "ca", "bạc", "chục", "chục rưỡi", "hăm", "bốn nhăm")
 * và các biến thể phát âm L2, đồng thời giữ chặt tính mơ hồ của "cỡ"/"tầm"/"khoảng" (INV-02).
 */

export const LEXICON_VERSION = lexiconData.lexicon_version;
export const REFERENCE_MIN_VND = lexiconData.reference_range.min_vnd;
export const REFERENCE_MAX_VND = lexiconData.reference_range.max_vnd;
export const AMOUNT_RANGE_WARNING = lexiconData.reference_range.warning_code;

export type MoneyNormalizationResult =
  | {
      status: "ok";
      amountVnd: number;
      warnings: string[];
      usedSlang: string | null;
    }
  | {
      status: "clarify";
      reasonCode: "MISSING_AMOUNT" | "AMBIGUOUS_SLANG";
      message: string;
    }
  | {
      status: "empty";
    };

const DIGIT_WORDS: Record<string, number> = lexiconData.digits;
const SLANG_UNITS = lexiconData.slang_units;
const VAGUE_QUANTIFIERS = lexiconData.vague_quantifiers_triggering_clarify;
const ZERO_EXPRESSIONS = lexiconData.zero_amount_expressions_triggering_clarify;

const APPROXIMATE_AMOUNT_REGEX =
  /(?<![\p{L}\p{N}])(cỡ|tầm|khoảng)\s+(?:\d+(?:[.,]\d+)*(?:k|ca|tr|ngàn|nghìn|nghàn|ngàng|nghình|triệu|chiệu|đ|vnd|vnđ)?|một|hai|ba|bốn|bổn|năm|lăm|sáu|xáu|bảy|bẩy|bẫy|bãy|tám|chín|chính|mười|mươi|mưới|mưi|hăm|chục|chụt|trục|trăm|chăm|triệu|chiệu|xị|sị|củ|chai|lít|nửa|mấy|vài)(?![\p{L}\p{N}])/iu;

const AMBIGUOUS_CA_CONTEXT_REGEX =
  /(?<![\p{L}\p{N}])(?:(\d+|một|hai|ba|bốn|bổn|năm|sáu|xáu|bảy|bẩy|bẫy|bãy|tám|chín|chính|mười|mấy|vài)\s+ca\s+(nước|nhựa|inox|men|sứ|giữ nhiệt|trà|bia|sữa|đá|trực|làm|sáng|chiều|tối|đêm|kíp|bệnh|cấp cứu|mổ|phẫu thuật)|(trực|đổi|xoay)\s+(\d+|một|hai|ba|mấy|vài)\s+ca)(?![\p{L}\p{N}])/iu;

const PHYSICAL_CHUC_NOUN_REGEX =
  /(?<![\p{L}\p{N}])(?:\d+|một|hai|ba|bốn|bổn|năm|sáu|xáu|bảy|bẩy|bẫy|bãy|tám|chín|chính|mấy|vài)?\s*(?:chục|chụt|trục)(?:\s+(?:rưỡi|rưởi|gưỡi|gưởi))?\s+(trứng|hột|quả|trái|cái|chiếc|con|gói|hộp|lon|chai|ký|kg|cây|bó|quyển|cuốn|nem|bánh)(?![\p{L}\p{N}])/iu;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/["""'']/g, "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasVietnameseWord(text: string, phrase: string): boolean {
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(phrase.toLowerCase())}(?![\\p{L}\\p{N}])`,
    "iu"
  );
  return regex.test(text);
}

function buildRangeWarnings(amountVnd: number): string[] {
  if (amountVnd < REFERENCE_MIN_VND || amountVnd > REFERENCE_MAX_VND) {
    return [AMOUNT_RANGE_WARNING];
  }
  return [];
}

const CHINH_FOLLOWING_NUMERIC_TOKENS = new Set([
  "mươi",
  "mưới",
  "mưi",
  "mười",
  "chục",
  "chụt",
  "trục",
  "trăm",
  "chăm",
  "nghìn",
  "ngàn",
  "nghình",
  "ngình",
  "ngìn",
  "nghì",
  "nhìn",
  "ngàng",
  "nghàn",
  "triệu",
  "chiệu",
  "trịu",
  "triêu",
  "tr",
  "củ",
  "chai",
  "xị",
  "sị",
  "lít",
  "cành",
  "ca",
  "k",
  "rưỡi",
  "rưởi",
  "gưỡi",
  "gưởi",
  "bạc",
  "đồng",
  "vnd",
  "vnđ",
  "đ",
  "lăm",
  "nhăm",
  "răm",
  "mốt",
  "tư",
]);

const CHINH_PRECEDING_NUMERIC_TOKENS = new Set([
  "mười",
  "mươi",
  "hăm",
  "chục",
  "linh",
  "lẻ",
  "triệu",
  "tr",
  "củ",
  "chai",
  "xị",
  "lít",
  "trăm",
]);

function normalizePhoneticMoneyTokens(rawTokens: string[]): string[] {
  const out = [...rawTokens];
  for (let i = 0; i < out.length; i += 1) {
    const t = out[i];
    if (t === "mưới" || t === "mưi") {
      out[i] = "mươi";
    } else if (
      t === "mười" &&
      i > 0 &&
      out[i - 1] !== "trăm" &&
      out[i - 1] !== "linh" &&
      out[i - 1] !== "lẻ"
    ) {
      const prevDigit = readSingleDigit(out[i - 1]);
      if (prevDigit !== null && prevDigit >= 2 && prevDigit <= 9) {
        out[i] = "mươi";
      }
    } else if (t === "xáu") {
      out[i] = "sáu";
    } else if (t === "bẫy" || t === "bãy") {
      out[i] = "bảy";
    } else if (t === "bổn") {
      out[i] = "bốn";
    } else if (
      t === "chính" &&
      ((i + 1 < out.length && CHINH_FOLLOWING_NUMERIC_TOKENS.has(out[i + 1])) ||
        (i > 0 && CHINH_PRECEDING_NUMERIC_TOKENS.has(out[i - 1])))
    ) {
      out[i] = "chín";
    } else if (
      t === "nghình" ||
      t === "ngình" ||
      t === "ngìn" ||
      t === "nghì" ||
      (t === "nhìn" &&
        i > 0 &&
        (out[i - 1] === "mười" ||
          out[i - 1] === "mươi" ||
          out[i - 1] === "chục" ||
          out[i - 1] === "trăm" ||
          readSingleDigit(out[i - 1]) !== null))
    ) {
      out[i] = "nghìn";
    } else if (t === "ngàng" || t === "nghàn") {
      out[i] = "ngàn";
    } else if (t === "chiệu" || t === "trịu" || t === "triêu") {
      out[i] = "triệu";
    } else if (t === "rưởi" || t === "gưỡi" || t === "gưởi") {
      out[i] = "rưỡi";
    } else if (
      (t === "trục" || t === "chụt") &&
      (i === 0 ||
        out[i - 1] === "nửa" ||
        LEADING_SPEND_PARTICLES.has(out[i - 1]) ||
        readSingleDigit(out[i - 1]) !== null)
    ) {
      out[i] = "chục";
    } else if (
      t === "sị" &&
      i > 0 &&
      (out[i - 1] === "nửa" ||
        out[i - 1] === "mấy" ||
        out[i - 1] === "vài" ||
        out[i - 1] === "mười" ||
        out[i - 1] === "mươi" ||
        out[i - 1] === "chục" ||
        readSingleDigit(out[i - 1]) !== null)
    ) {
      out[i] = "xị";
    } else if (
      t === "răm" &&
      i > 0 &&
      (out[i - 1] === "mười" ||
        out[i - 1] === "mươi" ||
        out[i - 1] === "hăm" ||
        readSingleDigit(out[i - 1]) !== null)
    ) {
      out[i] = "lăm";
    } else if (t === "chăm" && i > 0 && readSingleDigit(out[i - 1]) !== null) {
      out[i] = "trăm";
    }
  }
  return out;
}

function checkZeroOnly(text: string): MoneyNormalizationResult | null {
  for (const zeroExpr of ZERO_EXPRESSIONS) {
    if (hasVietnameseWord(text, zeroExpr)) {
      return {
        status: "clarify",
        reasonCode: "MISSING_AMOUNT",
        message: "Số tiền giao dịch phải lớn hơn 0 đ.",
      };
    }
  }
  return null;
}

function checkVagueOrZero(text: string): MoneyNormalizationResult | null {
  const zero = checkZeroOnly(text);
  if (zero) return zero;

  for (const vague of VAGUE_QUANTIFIERS) {
    if (hasVietnameseWord(text, vague)) {
      return {
        status: "clarify",
        reasonCode: "AMBIGUOUS_SLANG",
        message: `Số tiền không rõ ràng ("${vague}"). Vui lòng nêu chính xác số tiền (đ).`,
      };
    }
  }

  const approxMatch = text.match(APPROXIMATE_AMOUNT_REGEX);
  if (approxMatch) {
    const word = approxMatch[1];
    return {
      status: "clarify",
      reasonCode: "AMBIGUOUS_SLANG",
      message: `Số tiền ước lượng ("${word}") chưa xác định chính xác. Vui lòng nhập rõ số tiền (đ).`,
    };
  }

  return null;
}

function hasSlangTokenOrVariant(text: string, token: string): boolean {
  if (hasVietnameseWord(text, token)) return true;
  if (token === "xị" && hasVietnameseWord(text, "sị")) return true;
  return false;
}

function checkAmbiguousSlangContext(
  combinedText: string,
  amountText: string
): MoneyNormalizationResult | null {
  for (const slang of SLANG_UNITS) {
    if (!hasSlangTokenOrVariant(amountText, slang.token)) {
      continue;
    }

    // Kiểm tra xem câu có chứa danh từ vật lý / đơn vị đo trùng từ lóng hay không
    const matchedNoun = slang.ambiguous_context_nouns.find((noun) =>
      hasVietnameseWord(combinedText, noun)
    );
    if (matchedNoun) {
      return {
        status: "clarify",
        reasonCode: "AMBIGUOUS_SLANG",
        message: `Từ "${slang.token}" đi cùng "${matchedNoun}" có thể là đơn vị số lượng/thể tích chứ không phải tiền. Vui lòng nhập rõ số tiền (đ).`,
      };
    }
  }

  if (
    hasVietnameseWord(amountText, "ca") &&
    AMBIGUOUS_CA_CONTEXT_REGEX.test(combinedText)
  ) {
    return {
      status: "clarify",
      reasonCode: "AMBIGUOUS_SLANG",
      message:
        'Từ "ca" trong câu này có thể chỉ vật chứa hoặc ca làm việc chứ không phải đơn vị nghìn đồng. Vui lòng nhập rõ số tiền (đ).',
    };
  }

  return null;
}

function readSingleDigit(token: string): number | null {
  if (/^\d+$/.test(token)) {
    const n = Number.parseInt(token, 10);
    return Number.isFinite(n) ? n : null;
  }
  if (Object.prototype.hasOwnProperty.call(DIGIT_WORDS, token)) {
    return DIGIT_WORDS[token];
  }
  return null;
}

/**
 * Chuyển một cụm số tiếng Việt nguyên nhỏ (< 1000) thành số nguyên.
 * Ví dụ: "bốn lăm" -> 45, "hăm lăm" -> 25, "chục" -> 10, "chục rưỡi" -> 15,
 * "hai chục rưỡi" -> 25, "hai trăm năm mươi" -> 250, "hai trăm mốt" -> 210.
 */
function parseVietnameseSubThousand(tokens: string[]): number | null {
  if (tokens.length === 0) return null;

  // Cho phép số nguyên dạng chữ số đi kèm
  if (tokens.length === 1 && /^\d+$/.test(tokens[0])) {
    return Number.parseInt(tokens[0], 10);
  }
  if (tokens.length === 1 && /^\d+[.,]\d+$/.test(tokens[0])) {
    return Number.parseFloat(tokens[0].replace(",", "."));
  }

  let total = 0;
  let i = 0;
  let matchedAny = false;

  // "một trăm" / "hai trăm" / "trăm"
  if (tokens[i] === "trăm") {
    total += 100;
    i += 1;
    matchedAny = true;
  } else if (i + 1 < tokens.length && tokens[i + 1] === "trăm") {
    const h = readSingleDigit(tokens[i]);
    if (h === null) return null;
    total += h * 100;
    i += 2;
    matchedAny = true;
  }

  // Phần còn lại sau "trăm"
  const rem = tokens.slice(i);
  if (rem.length === 0) {
    return matchedAny ? total : null;
  }

  // "linh năm" / "lẻ bốn"
  if ((rem[0] === "linh" || rem[0] === "lẻ") && rem.length === 2) {
    const d = readSingleDigit(rem[1]);
    if (d === null) return null;
    return total + d;
  }

  // "nửa" / "rưỡi" sau "trăm": "hai trăm rưỡi" -> 250
  if (rem.length === 1 && rem[0] === "rưỡi" && matchedAny) {
    return total + 50;
  }

  // 1 token còn lại: "mười", "chục", "hăm", "mốt", "tư", "lăm", "năm", "hai"
  if (rem.length === 1) {
    if (rem[0] === "mười" || rem[0] === "chục") return total + 10;
    if (rem[0] === "hăm") return total + 20;
    const d = readSingleDigit(rem[0]);
    if (d === null) return null;
    // Nếu có hàng trăm phía trước: "hai trăm mốt" -> 210, "hai trăm tư" -> 240, "hai trăm năm" -> 250
    if (matchedAny) {
      return total + d * 10;
    }
    return d;
  }

  // "chục rưỡi" -> 15
  if (rem.length === 2 && rem[0] === "chục" && rem[1] === "rưỡi") {
    return total + 15;
  }

  // "hăm X": "hăm lăm" -> 25, "hăm mốt" -> 21, "hăm tư" -> 24
  if (rem[0] === "hăm" && rem.length === 2) {
    const ones = readSingleDigit(rem[1]);
    if (ones === null || ones > 9) return null;
    return total + 20 + ones;
  }

  // "X chục": "ba chục" -> 30, "ba chục rưỡi" -> 35, "ba chục năm" -> 35
  if (rem[1] === "chục") {
    const tens = readSingleDigit(rem[0]);
    if (tens === null) return null;
    let val = total + tens * 10;
    if (rem.length === 3) {
      if (rem[2] === "rưỡi") {
        val += 5;
      } else {
        const ones = readSingleDigit(rem[2]);
        if (ones === null) return null;
        val += ones;
      }
    } else if (rem.length > 3) {
      return null;
    }
    return val;
  }

  // "mười X": "mười lăm" -> 15, "mười hai" -> 12
  if (rem[0] === "mười" && rem.length === 2) {
    if (rem[1] === "rưỡi") return total + 15;
    const ones = readSingleDigit(rem[1]);
    if (ones === null) return null;
    return total + 10 + ones;
  }

  // "X mươi (Y)": "bốn mươi lăm" -> 45, "hai mươi mốt" -> 21
  if (rem[1] === "mươi") {
    const tens = readSingleDigit(rem[0]);
    if (tens === null) return null;
    let val = total + tens * 10;
    if (rem.length === 3) {
      if (rem[2] === "rưỡi") {
        val += 5;
      } else {
        const ones = readSingleDigit(rem[2]);
        if (ones === null) return null;
        val += ones;
      }
    } else if (rem.length > 3) {
      return null;
    }
    return val;
  }

  // Cách nói tắt 2 chữ số: "bốn lăm" -> 45, "sáu lăm" -> 65, "ba lăm" -> 35, "tám lăm" -> 85
  if (rem.length === 2) {
    const tens = readSingleDigit(rem[0]);
    const ones = readSingleDigit(rem[1]);
    if (tens !== null && ones !== null && tens >= 2 && tens <= 9 && ones <= 9) {
      return total + tens * 10 + ones;
    }
  }

  return null;
}

function isThousandUnitToken(token: string): boolean {
  return token === "ngàn" || token === "nghìn" || token === "k" || token === "ca";
}

/**
 * Chuẩn hóa phần đuôi sau đơn vị lớn (vd: "1 triệu 2" -> +200.000, "1 triệu rưỡi" -> +500.000, "1 triệu hai trăm năm mươi ngàn" -> +250.000).
 */
function parseRemainderAfterUnit(
  tailTokens: string[],
  unitValue: number
): number | null {
  if (tailTokens.length === 0) return 0;

  if (tailTokens[0] === "rưỡi") {
    if (tailTokens.length === 1) {
      return unitValue * 0.5;
    }
    return null;
  }

  // Nếu còn đơn vị nghìn/ngàn/k/ca trong đuôi (vd: "hai trăm năm mươi ngàn")
  const kIdx = tailTokens.findIndex(isThousandUnitToken);
  if (kIdx !== -1 && unitValue >= 1_000_000) {
    const kPart = parseVietnameseSubThousand(tailTokens.slice(0, kIdx));
    if (kPart === null) return null;
    const afterK = tailTokens.slice(kIdx + 1);
    const kTail =
      afterK.length === 0 ? 0 : parseRemainderAfterUnit(afterK, 1_000);
    if (kTail === null) return null;
    return kPart * 1_000 + kTail;
  }

  // Đuôi 1 chữ số hoặc chữ: "1 triệu 2", "hai triệu tư", "một chai tám", "một củ tám"
  if (tailTokens.length === 1) {
    const single = readSingleDigit(tailTokens[0]);
    if (single !== null && single >= 1 && single <= 9) {
      return single * (unitValue / 10);
    }
    return null;
  }

  // Đuôi không có đơn vị (vd: "1 triệu hai trăm" -> 1.200.000)
  const sub = parseVietnameseSubThousand(tailTokens);
  if (sub !== null && sub > 0 && sub < 1000) {
    if (unitValue === 1_000_000) {
      return sub * 1_000;
    }
    if (unitValue === 100_000) {
      return sub * 1_000;
    }
    if (unitValue === 1_000) {
      return sub;
    }
  }

  return null;
}

const LEADING_SPEND_PARTICLES = new Set([
  "hết",
  "hệt",
  "hếch",
  "tốn",
  "mất",
  "giá",
  "thu",
  "được",
]);

const TRAILING_MODAL_PARTICLES = new Set([
  "lận",
  "luôn",
  "rồi",
  "nha",
  "nhé",
  "á",
  "ạ",
  "thôi",
  "đấy",
  "đó",
  "nè",
  "hen",
  "nghen",
  "mô",
  "rứa",
]);

function parseTokensToVnd(
  rawInputTokens: string[],
  combinedText: string
): { amountVnd: number; usedSlang: string | null } | null {
  const rawTokens = normalizePhoneticMoneyTokens(rawInputTokens);

  // Loại bỏ đơn vị tiền cuối câu và tiểu từ tình thái ("lận", "luôn", "rồi"...)
  const tokens = rawTokens.filter(
    (t) => t !== "đồng" && t !== "vnd" && t !== "vnđ" && t !== "đ"
  );
  // Loại bỏ động từ chi phí lỡ dính ở đầu amount_raw ("hết 45 ngàn", "hệt hai mưới nghìn")
  while (
    tokens.length > 1 &&
    LEADING_SPEND_PARTICLES.has(tokens[0])
  ) {
    tokens.shift();
  }
  while (
    tokens.length > 1 &&
    TRAILING_MODAL_PARTICLES.has(tokens[tokens.length - 1])
  ) {
    tokens.pop();
  }

  // Phương ngữ Nam/Trung: hậu tố "bạc" ở cuối cụm tiền ("năm chục bạc" = 50.000, "hai trăm bạc" = 200.000, "50 ngàn bạc" = 50.000).
  // Tuyệt đối không cắt "bạc" nếu nằm trong "bạc xỉu" hoặc đồ trang sức bạc.
  let hadTrailingBac = false;
  if (
    tokens.length >= 2 &&
    tokens[tokens.length - 1] === "bạc" &&
    !hasVietnameseWord(combinedText, "bạc xỉu") &&
    !/(?<![\p{L}\p{N}])(nhẫn|dây chuyền|lắc|vòng|bông tai)\s+bạc(?![\p{L}\p{N}])/iu.test(
      combinedText
    )
  ) {
    tokens.pop();
    hadTrailingBac = true;
  }

  if (tokens.length === 0) return null;

  // 1. Trường hợp viết dính số + đơn vị: "45k", "45ca", "1.5tr", "1,5tr", "35.000", "1.250.000"
  if (tokens.length === 1) {
    const compact = tokens[0];
    const kMatch = compact.match(/^(\d+(?:[.,]\d+)?)(k|ca|ngàn|nghìn)$/);
    if (kMatch) {
      const val = Number.parseFloat(kMatch[1].replace(",", "."));
      if (Number.isFinite(val) && val > 0) {
        return { amountVnd: Math.round(val * 1_000), usedSlang: null };
      }
    }
    const trMatch = compact.match(/^(\d+(?:[.,]\d+)?)(tr|triệu)$/);
    if (trMatch) {
      const val = Number.parseFloat(trMatch[1].replace(",", "."));
      if (Number.isFinite(val) && val > 0) {
        return { amountVnd: Math.round(val * 1_000_000), usedSlang: null };
      }
    }
    // Số định dạng phân cách hàng nghìn: 45.000, 1.250.000, 45,000
    if (/^\d{1,3}([.,]\d{3})+$/.test(compact)) {
      const val = Number.parseInt(compact.replace(/[.,]/g, ""), 10);
      if (Number.isFinite(val) && val > 0) {
        return { amountVnd: val, usedSlang: null };
      }
    }
    // Số nguyên trần
    if (/^\d+$/.test(compact)) {
      const val = Number.parseInt(compact, 10);
      if (Number.isFinite(val) && val > 0) {
        return { amountVnd: val, usedSlang: null };
      }
    }
  }

  // 2. Trường hợp "nửa triệu", "nửa củ", "nửa xị", "nửa lít"
  if (tokens.length === 2 && tokens[0] === "nửa") {
    if (tokens[1] === "triệu" || tokens[1] === "tr") {
      return { amountVnd: 500_000, usedSlang: null };
    }
    const slangHalf = SLANG_UNITS.find((s) => s.token === tokens[1]);
    if (slangHalf) {
      return {
        amountVnd: Math.round(slangHalf.multiplier_vnd * 0.5),
        usedSlang: slangHalf.token,
      };
    }
  }

  // 3. Kiểm tra từ lóng có trong lexicon_v1.json (cành, xị, lít, củ, chai)
  for (const slang of SLANG_UNITS) {
    const sIdx = tokens.indexOf(slang.token);
    if (sIdx !== -1) {
      const head = parseVietnameseSubThousand(tokens.slice(0, sIdx));
      if (head === null || head <= 0) return null;
      const tail = parseRemainderAfterUnit(
        tokens.slice(sIdx + 1),
        slang.multiplier_vnd
      );
      if (tail === null) return null;
      return {
        amountVnd: Math.round(head * slang.multiplier_vnd + tail),
        usedSlang: slang.token,
      };
    }
  }

  // 4. Đơn vị lớn chuẩn: triệu / tr
  const trIdx = tokens.findIndex((t) => t === "triệu" || t === "tr");
  if (trIdx !== -1) {
    const head = parseVietnameseSubThousand(tokens.slice(0, trIdx));
    if (head === null || head <= 0) return null;
    const tail = parseRemainderAfterUnit(tokens.slice(trIdx + 1), 1_000_000);
    if (tail === null) return null;
    return {
      amountVnd: Math.round(head * 1_000_000 + tail),
      usedSlang: null,
    };
  }

  // 5. Đơn vị nghìn / ngàn / k / ca
  const kIdx = tokens.findIndex(isThousandUnitToken);
  if (kIdx !== -1) {
    const head = parseVietnameseSubThousand(tokens.slice(0, kIdx));
    if (head === null || head <= 0) return null;
    const tail = parseRemainderAfterUnit(tokens.slice(kIdx + 1), 1_000);
    if (tail === null) return null;
    return {
      amountVnd: Math.round(head * 1_000 + tail),
      usedSlang: null,
    };
  }

  // 6. Không có đơn vị nghìn/triệu tường minh:
  //    - Nếu có từ "đồng" / "vnd" (vd: "năm trăm đồng" -> 500)
  //    - Nếu không có từ "đồng":
  //      + "hai trăm mốt" / "hai trăm bạc" -> 210.000 / 200.000
  //      + "ba chục" / "chục rưỡi" / "năm chục bạc" -> 30.000 / 15.000 / 50.000
  const hasExplicitDong =
    !hadTrailingBac &&
    rawTokens.some(
      (t) => t === "đồng" || t === "vnd" || t === "vnđ" || t === "đ"
    );
  const sub = parseVietnameseSubThousand(tokens);
  if (sub !== null && sub > 0) {
    if (hasExplicitDong) {
      return { amountVnd: Math.round(sub), usedSlang: null };
    }
    if (tokens.includes("trăm") && sub >= 100 && sub < 1000) {
      return { amountVnd: Math.round(sub * 1_000), usedSlang: null };
    }
    if (tokens.includes("chục") && sub >= 10 && sub < 100) {
      return { amountVnd: Math.round(sub * 1_000), usedSlang: null };
    }
  }

  return null;
}

/**
 * Chuẩn hóa biểu thức số tiền tiếng Việt sang số nguyên dương VND.
 * @param amountText Cụm tiền từ LLM (amount_raw) hoặc biểu thức ứng viên
 * @param fullTranscript Câu transcript gốc để kiểm tra ngữ cảnh từ lóng mơ hồ (vd: "2 lít xăng")
 */
export function normalizeVietnameseMoney(
  amountText: string | null,
  fullTranscript?: string
): MoneyNormalizationResult {
  const combined = normalizeText(fullTranscript ?? amountText ?? "");
  if (!amountText || !amountText.trim()) {
    // Chỉ chặn biểu thức 0đ/miễn phí trên toàn câu; lượng từ "mấy/vài" ngoài cụm tiền
    // (vd: "mấy hộp sữa", "mấy hôm trước") không được báo nhầm khi amount_raw rỗng.
    const zero = combined ? checkZeroOnly(combined) : null;
    if (zero) return zero;
    return { status: "empty" };
  }

  // Làm sạch hậu tố gắn liền: "1.250.000đ" -> "1.250.000 đ", "35.000vnd" -> "35.000 vnd"
  const cleaned = normalizeText(amountText)
    .replace(/(\d)(đ|vnđ|vnd)$/u, "$1 $2")
    .replace(/[,;:!?]+$/g, "")
    .trim();

  if (!cleaned) {
    return { status: "empty" };
  }

  const zeroOrVague = checkVagueOrZero(cleaned);
  if (zeroOrVague) {
    return zeroOrVague;
  }

  const ambigSlang = checkAmbiguousSlangContext(combined || cleaned, cleaned);
  if (ambigSlang) {
    return ambigSlang;
  }

  // Chặn "một chục trứng" / "hai chục quả cam" (số lượng vật phẩm, chưa có giá tiền)
  if (
    (hasVietnameseWord(cleaned, "chục") ||
      hasVietnameseWord(cleaned, "chụt") ||
      hasVietnameseWord(cleaned, "trục")) &&
    !/\b(ngàn|nghìn|nghàn|ngàng|nghình|k|ca|cành|bạc|đồng|vnd|vnđ)\b/iu.test(
      cleaned
    ) &&
    PHYSICAL_CHUC_NOUN_REGEX.test(combined || cleaned)
  ) {
    return {
      status: "clarify",
      reasonCode: "MISSING_AMOUNT",
      message:
        'Từ "chục" trong câu này đang chỉ số lượng vật phẩm (10 cái/quả). Vui lòng cho biết tổng số tiền (đ).',
    };
  }

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const parsed = parseTokensToVnd(tokens, combined || cleaned);

  if (!parsed || !Number.isInteger(parsed.amountVnd) || parsed.amountVnd <= 0) {
    return { status: "empty" };
  }

  return {
    status: "ok",
    amountVnd: parsed.amountVnd,
    warnings: buildRangeWarnings(parsed.amountVnd),
    usedSlang: parsed.usedSlang,
  };
}

/**
 * Kiểm tra xem câu transcript gốc có chứa biểu thức từ lóng mơ hồ hoặc số lượng mơ hồ không,
 * ngay cả khi LLM bỏ sót amount_raw.
 */
export function detectAmbiguousMoneyInTranscript(
  transcript: string
): MoneyNormalizationResult | null {
  const normalized = normalizeText(transcript);
  if (!normalized) return null;

  const approxMatch = normalized.match(APPROXIMATE_AMOUNT_REGEX);
  if (approxMatch) {
    return {
      status: "clarify",
      reasonCode: "AMBIGUOUS_SLANG",
      message: `Phát hiện số tiền ước lượng ("${approxMatch[1]}"). Vui lòng nhập chính xác số tiền (đ).`,
    };
  }

  for (const vague of VAGUE_QUANTIFIERS) {
    if (hasVietnameseWord(normalized, vague)) {
      const hasSlang = SLANG_UNITS.some((s) =>
        hasSlangTokenOrVariant(normalized, s.token)
      );
      if (hasSlang) {
        return {
          status: "clarify",
          reasonCode: "AMBIGUOUS_SLANG",
          message: `Phát hiện cách nói số tiền không rõ ("${vague}"). Vui lòng nhập chính xác số tiền (đ).`,
        };
      }
    }
  }

  for (const slang of SLANG_UNITS) {
    if (!hasSlangTokenOrVariant(normalized, slang.token)) continue;
    const matchedNoun = slang.ambiguous_context_nouns.find((noun) =>
      hasVietnameseWord(normalized, noun)
    );
    if (matchedNoun) {
      return {
        status: "clarify",
        reasonCode: "AMBIGUOUS_SLANG",
        message: `Từ "${slang.token}" đi cùng "${matchedNoun}" có thể là đơn vị đo/vật chứa chứ không phải tiền. Vui lòng nhập rõ số tiền (đ).`,
      };
    }
  }

  if (
    hasVietnameseWord(normalized, "ca") &&
    AMBIGUOUS_CA_CONTEXT_REGEX.test(normalized)
  ) {
    return {
      status: "clarify",
      reasonCode: "AMBIGUOUS_SLANG",
      message:
        'Từ "ca" trong câu này có thể chỉ vật chứa hoặc ca làm việc chứ không phải tiền. Vui lòng nhập rõ số tiền (đ).',
    };
  }

  for (const zeroExpr of ZERO_EXPRESSIONS) {
    if (hasVietnameseWord(normalized, zeroExpr)) {
      return {
        status: "clarify",
        reasonCode: "MISSING_AMOUNT",
        message: "Số tiền giao dịch bằng 0 hoặc miễn phí không thể lưu.",
      };
    }
  }

  return null;
}

const TRANSCRIPT_MONEY_ANCHOR_REGEX =
  /(?:^\d{4,}$|^\d{1,3}(?:[.,]\d{3})+$|^\d+(?:[.,]\d+)?(?:k|ca|tr|ngàn|nghìn|nghàn|triệu|đ|vnd|vnđ)$|^(?:nghìn|ngàn|nghình|ngình|ngìn|nghì|nhìn|ngàng|nghàn|k|ca|cành|triệu|chiệu|trịu|triêu|tr|trăm|chăm|chục|chụt|trục|xị|sị|lít|củ|chai|bạc|đồng|vnd|vnđ|đ)$)/iu;

/**
 * Quét tất định cụm số tiền trực tiếp từ câu transcript gốc (hỗ trợ cả biến thể âm vị STT như
 * "hệt hai mưới nghìn", "hai chăm nghìn", "ba chiệu rưởi", "hai chục gưỡi") mà KHÔNG bao giờ
 * nhận nhầm lượng từ danh từ không có đơn vị tiền ("một tô", "2 cái áo").
 */
export function extractMoneyFromTranscript(
  rawTranscript: string
): {
  result: MoneyNormalizationResult;
  matchedPhrase: string | null;
} {
  const ambig = detectAmbiguousMoneyInTranscript(rawTranscript);
  if (ambig && ambig.status === "clarify") {
    return { result: ambig, matchedPhrase: null };
  }

  const prepared = normalizeText(rawTranscript)
    .replace(/(\d)(đ|vnđ|vnd)(?![\p{L}\p{N}])/gu, "$1 $2")
    .replace(/[;:!?()[\]{}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!prepared) {
    return { result: { status: "empty" }, matchedPhrase: null };
  }

  const rawWords = prepared
    .split(" ")
    .map((w) => w.replace(/^[.,]+|[.,]+$/g, ""))
    .filter(Boolean);

  for (let end = rawWords.length - 1; end >= 0; end -= 1) {
    const maxLen = Math.min(7, end + 1);
    for (let len = maxLen; len >= 1; len -= 1) {
      const start = end - len + 1;
      const slice = rawWords.slice(start, end + 1);
      if (!slice.some((w) => TRANSCRIPT_MONEY_ANCHOR_REGEX.test(w))) {
        continue;
      }
      const phrase = slice.join(" ");
      const res = normalizeVietnameseMoney(phrase, rawTranscript);
      if (res.status !== "empty") {
        return { result: res, matchedPhrase: phrase };
      }
    }
  }

  return { result: { status: "empty" }, matchedPhrase: null };
}

/**
 * Gắn cảnh báo nếu số tiền ngoài ngưỡng tham chiếu 1.000 – 10.000.000 đ (không âm thầm xóa).
 */
export function getAmountWarnings(amountVnd: number): string[] {
  return buildRangeWarnings(amountVnd);
}

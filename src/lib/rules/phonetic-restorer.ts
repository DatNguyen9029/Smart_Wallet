/**
 * Khôi phục âm vị / thanh điệu tiếng Việt cho kết quả STT bị nhiễu ("Ý bạn là: ...").
 *
 * Nguyên tắc học thuật & trải nghiệm (INV-01, INV-02, INV-10):
 * 1. KHÔNG sửa các từ phương ngữ Bắc - Trung - Nam hợp lệ ("bữa ni", "hôm tê", "bữa qua",
 *    "ngàn", "bạc", "chục", "dĩa", "hớt tóc", "gởi xe", "vá vỏ", "bốn nhăm", "hăm lăm"...).
 * 2. CHỈ khôi phục khi phát hiện lỗi âm vị/thanh điệu vô nghĩa trong ngữ cảnh chi tiêu
 *    (ví dụ: "cơm sượng" -> "cơm sườn", "hệt hai mưới nghìn" -> "hết hai mươi nghìn",
 *    "đồ săng" -> "đổ xăng", "hai chăm nghìn" -> "hai trăm nghìn").
 * 3. CHẶN TUYỆT ĐỐI ảo giác số tiền (Hallucination Guard): nếu câu gốc không có số/lượng từ,
 *    gợi ý không bao giờ được tự bịa thêm con số (ví dụ cấm biến "Đổ xăng" -> "Đổ xăng 50 nghìn").
 */

export interface PhoneticRestorationResult {
  restored: string;
  changed: boolean;
  matchedFixes: string[];
}

interface ContextualPhoneticRule {
  id: string;
  pattern: RegExp;
  replace: (match: string, ...groups: string[]) => string;
}

function matchCaseFirst(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  const first = source.charAt(0);
  const isUpper =
    first === first.toUpperCase() && first !== first.toLowerCase();
  if (!isUpper) return replacement;
  return replacement.charAt(0).toUpperCase() + replacement.slice(1);
}

const VALID_TENS_BEFORE_LAM = new Set([
  "mười",
  "mươi",
  "mưới",
  "hăm",
  "hai",
  "ba",
  "bốn",
  "năm",
  "sáu",
  "bảy",
  "bẩy",
  "tám",
  "chín",
]);

const PHONETIC_RULES: readonly ContextualPhoneticRule[] = [
  // 1. Giới từ / động từ chỉ chi phí trước cụm số: "hệt hai mưới" -> "hết hai mưới"
  {
    id: "het_before_number",
    pattern:
      /(?<![\p{L}\p{N}])(hệt|hếch)(?=\s+(?:\d+|một|hai|ba|bốn|năm|lăm|sáu|bảy|bẩy|tám|chín|mười|hăm|chục|trăm|chăm|triệu|chiệu|trịu|triêu|củ|chai|xị|lít|nửa|mấy|vài))(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "hết"),
  },

  // 2. Lỗi thanh điệu & phụ âm số đếm / đơn vị tiền tệ (bao gồm biến thể phát âm L2 & l/n)
  {
    id: "lam_before_scale",
    pattern:
      /(?<![\p{L}\p{N}])lăm(?=\s+(?:mươi|mưới|chục|trăm|chăm)(?![\p{L}\p{N}]))/giu,
    replace: (m) => matchCaseFirst(m, "năm"),
  },
  {
    id: "lam_standalone_before_unit",
    pattern:
      /(?:(^)(lăm)|(?<![\p{L}\p{N}])([\p{L}\p{N}]+)(\s+)(lăm))(?=\s+(?:nghìn|ngàn|nghình|ngình|ngìn|ngàng|triệu|chiệu|trịu|triêu|củ|chai|xị|lít|cành|ca|k)(?![\p{L}\p{N}]))/giu,
    replace: (match, startAnchor, startLam, prevWord, space, afterPrevLam) => {
      if (startLam) {
        return `${startAnchor}${matchCaseFirst(startLam, "năm")}`;
      }
      if (prevWord && VALID_TENS_BEFORE_LAM.has(prevWord.toLowerCase())) {
        return match;
      }
      return `${prevWord}${space}${matchCaseFirst(afterPrevLam, "năm")}`;
    },
  },
  {
    id: "muoi_tonal",
    pattern:
      /(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)\s+mưới(?![\p{L}\p{N}])/giu,
    replace: (_m, tens) => `${tens} mươi`,
  },
  {
    id: "muoi_before_unit",
    pattern:
      /(?<![\p{L}\p{N}])mưới\s+(mốt|hai|ba|bốn|tư|lăm|nhăm|sáu|bảy|tám|chín|nghìn|ngàn|nghình|ngình|ngìn|ngàng)(?![\p{L}\p{N}])/giu,
    replace: (m, tail) => matchCaseFirst(m, `mươi ${tail.toLowerCase()}`),
  },
  {
    id: "ram_after_tens",
    pattern: /(?<![\p{L}\p{N}])(mười|mươi|hăm)\s+răm(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} lăm`,
  },
  {
    id: "cham_hundred_l2",
    pattern:
      /(?<![\p{L}\p{N}])(một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)\s+chăm(?=\s+(?:linh|lẻ|mốt|tư|rưỡi|rưởi|mười|mươi|mưới|hai|ba|bốn|năm|sáu|bảy|tám|chín|nghìn|ngàn|nghình|ngình|ngìn|ngàng|đồng|bạc|k|ca|cành)|$)(?![\p{L}\p{N}])/giu,
    replace: (_m, digit) => `${digit} trăm`,
  },
  {
    id: "nghin_phonetic",
    pattern: /(?<![\p{L}\p{N}])(nghình|ngình|ngìn)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "nghìn"),
  },
  {
    id: "ngan_phonetic",
    pattern: /(?<![\p{L}\p{N}])ngàng(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "ngàn"),
  },
  {
    id: "trieu_l2",
    pattern:
      /(?<![\p{L}\p{N}])(\d+|một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín|mười|mươi|chục|trăm|nửa)\s+(chiệu|trịu|triêu)(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} triệu`,
  },
  {
    id: "ruoi_tonal",
    pattern:
      /(?<![\p{L}\p{N}])(trăm|triệu|nghìn|ngàn|chục|củ|chai|xị|lít)\s+rưởi(?![\p{L}\p{N}])/giu,
    replace: (_m, unit) => `${unit} rưỡi`,
  },

  // 3. Cụm danh từ / động từ chi tiêu bị nghe nhầm âm vị hoặc thanh điệu
  {
    id: "com_suon",
    pattern: /(?<![\p{L}\p{N}])cơm\s+sượng(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "cơm sườn"),
  },
  {
    id: "com_tam",
    pattern: /(?<![\p{L}\p{N}])cơm\s+(?:tậm|tắm)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "cơm tấm"),
  },
  {
    id: "do_xang",
    pattern:
      /(?<![\p{L}\p{N}])(?:đồ\s+săng|đổ\s+săng|độ\s+xăng|độ\s+săng|đổ\s+xăn|đổ\s+săn|đồ\s+xăng)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "đổ xăng"),
  },
  {
    id: "bom_tien_cay_xang",
    pattern: /(?<![\p{L}\p{N}])(bơm|châm|mua|tiền|cây|trạm)\s+săng(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} xăng`,
  },
  {
    id: "pho_bo",
    pattern: /(?<![\p{L}\p{N}])(?:phở\s+bọ|phỡ\s+bò|phở\s+bồ|phỡ\s+bọ)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "phở bò"),
  },
  {
    id: "an_pho",
    pattern: /(?<![\p{L}\p{N}])ăn\s+phỡ(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "ăn phở"),
  },
  {
    id: "bun_bo",
    pattern: /(?<![\p{L}\p{N}])(?:bún\s+bọ|bún\s+bồ|búng\s+bò)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bún bò"),
  },
  {
    id: "bun_rieu",
    pattern: /(?<![\p{L}\p{N}])bún\s+riu(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bún riêu"),
  },
  {
    id: "bun_cha",
    pattern: /(?<![\p{L}\p{N}])bún\s+chã(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bún chả"),
  },
  {
    id: "hu_tieu",
    pattern: /(?<![\p{L}\p{N}])(?:hủ\s+tíu|hũ\s+tiếu|hũ\s+tíu)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "hủ tiếu"),
  },
  {
    id: "banh_mi",
    pattern: /(?<![\p{L}\p{N}])bánh\s+(?:mỉ|mị)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bánh mì"),
  },
  {
    id: "tra_sua",
    pattern: /(?<![\p{L}\p{N}])(?:trà\s+sửa|chà\s+sữa|chà\s+sửa)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "trà sữa"),
  },
  {
    id: "ca_phe",
    pattern: /(?<![\p{L}\p{N}])cà\s+(?:phế|phề)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "cà phê"),
  },
  {
    id: "nuoc_mia",
    pattern: /(?<![\p{L}\p{N}])nước\s+mĩa(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "nước mía"),
  },
  {
    id: "gui_xe",
    pattern: /(?<![\p{L}\p{N}])(?:gữi\s+xe|gửi\s+se|gởi\s+se|gữi\s+se)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "gửi xe"),
  },
  {
    id: "sua_rua_va_se",
    pattern: /(?<![\p{L}\p{N}])(sửa|rửa|vá|bơm|thay)\s+se(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} xe`,
  },
  {
    id: "thay_nhot",
    pattern: /(?<![\p{L}\p{N}])thay\s+nhợt(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "thay nhớt"),
  },
  {
    id: "tien_dien",
    pattern: /(?<![\p{L}\p{N}])tiền\s+(?:điệng|điên)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "tiền điện"),
  },
  {
    id: "tien_nuoc",
    pattern: /(?<![\p{L}\p{N}])tiền\s+nược(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "tiền nước"),
  },
  {
    id: "tien_tro",
    pattern: /(?<![\p{L}\p{N}])(tiền|phòng|nhà|thuê)\s+chọ(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} trọ`,
  },
  {
    id: "thuoc_cam",
    pattern: /(?<![\p{L}\p{N}])(?:thuốt\s+cảm|thuốt\s+cãm|thuốc\s+cãm)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "thuốc cảm"),
  },
  {
    id: "nhan_luong",
    pattern: /(?<![\p{L}\p{N}])(nhận|lãnh|tiền)\s+lươn(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} lương`,
  },
  {
    id: "hoc_phi",
    pattern: /(?<![\p{L}\p{N}])học\s+phỉ(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "học phí"),
  },
];

export function restoreVietnameseTranscript(
  rawTranscript: string
): PhoneticRestorationResult {
  const trimmed = rawTranscript.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return { restored: "", changed: false, matchedFixes: [] };
  }

  let current = trimmed;
  const matchedFixes: string[] = [];

  for (const rule of PHONETIC_RULES) {
    const next = current.replace(rule.pattern, (...args) => {
      const match = String(args[0]);
      const groups = args.slice(1, -2).map((g) => String(g ?? ""));
      return rule.replace(match, ...groups);
    });
    if (next !== current) {
      matchedFixes.push(rule.id);
      current = next;
    }
  }

  return {
    restored: current,
    changed: current !== trimmed,
    matchedFixes,
  };
}

function stripPunctuationAndLower(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,;:!?"'“”‘’()[\]{}\-–—/]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const DIALECT_PHRASE_CANONICAL_PAIRS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?<![\p{L}\p{N}])(?:bữa ni|hôm ni|bữa nay)(?![\p{L}\p{N}])/giu, "hôm nay"],
  [/(?<![\p{L}\p{N}])sáng ni(?![\p{L}\p{N}])/giu, "sáng nay"],
  [/(?<![\p{L}\p{N}])trưa ni(?![\p{L}\p{N}])/giu, "trưa nay"],
  [/(?<![\p{L}\p{N}])chiều ni(?![\p{L}\p{N}])/giu, "chiều nay"],
  [/(?<![\p{L}\p{N}])tối ni(?![\p{L}\p{N}])/giu, "tối nay"],
  [/(?<![\p{L}\p{N}])(?:hôm tê|bữa tê)(?![\p{L}\p{N}])/giu, "hôm kia"],
  [/(?<![\p{L}\p{N}])(?:bữa qua|hồi qua)(?![\p{L}\p{N}])/giu, "hôm qua"],
  [/^qua(?=\s)/iu, "hôm qua"],
  [/(?<![\p{L}\p{N}])(?:hồi hôm|hồi tối)(?![\p{L}\p{N}])/giu, "tối qua"],
  [/(?<![\p{L}\p{N}])(?:bữa hổm|hôm hổm|hổm rày)(?![\p{L}\p{N}])/giu, "hôm bữa"],
  [/(?<![\p{L}\p{N}])hớt tóc(?![\p{L}\p{N}])/giu, "cắt tóc"],
  [/(?<![\p{L}\p{N}])vá vỏ(?![\p{L}\p{N}])/giu, "vá lốp"],
  [/(?<![\p{L}\p{N}])thắng xe(?![\p{L}\p{N}])/giu, "phanh xe"],
  [/(?<![\p{L}\p{N}])bánh mỳ(?![\p{L}\p{N}])/giu, "bánh mì"],
  [/(?<![\p{L}\p{N}])(?:càfe|cafe|cf)(?![\p{L}\p{N}])/giu, "cà phê"],
  [/(?<![\p{L}\p{N}])gởi(?![\p{L}\p{N}])/giu, "gửi"],
  [/(?<![\p{L}\p{N}])lãnh(?=\s+lương)(?![\p{L}\p{N}])/giu, "nhận"],
  [/(?<![\p{L}\p{N}])dĩa(?![\p{L}\p{N}])/giu, "đĩa"],
  [/(?<![\p{L}\p{N}])(?:tô|chén)(?![\p{L}\p{N}])/giu, "bát"],
  [/(?<![\p{L}\p{N}])ly(?![\p{L}\p{N}])/giu, "cốc"],
  [/(?<![\p{L}\p{N}])đôi vớ(?![\p{L}\p{N}])/giu, "đôi tất"],
  [/(?<![\p{L}\p{N}])nhăm(?![\p{L}\p{N}])/giu, "lăm"],
  [/(?<![\p{L}\p{N}])hăm(?=\s+(?:mốt|hai|ba|bốn|tư|lăm|sáu|bảy|tám|chín|nghìn|ngàn|k|ca|cành|bạc))(?![\p{L}\p{N}])/giu, "hai mươi"],
  [/(?<![\p{L}\p{N}])một\s+chục(?![\p{L}\p{N}])/giu, "mười"],
  [/(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+chục(?![\p{L}\p{N}])/giu, "$1 mươi"],
  [/(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+lăm(?![\p{L}\p{N}])/giu, "$1 mươi lăm"],
  [/(?<![\p{L}])(\d+)\s*(?:ngàn|cành|ca|k)(?![\p{L}\p{N}])/giu, "$1 nghìn"],
  [/(?<![\p{L}])(\d+)\s*tr(?![\p{L}\p{N}])/giu, "$1 triệu"],
  [/(?<![\p{L}\p{N}])(?:ngàn|cành|ca|k)(?![\p{L}\p{N}])/giu, "nghìn"],
  [/(?<![\p{L}\p{N}])(mười|chục|mươi|trăm|nghìn|triệu)\s+bạc(?![\p{L}\p{N}])/giu, "$1 nghìn"],
  [/(?<![\p{L}\p{N}])(?:tôi|mình|em|đồng|vnđ|vnd)(?![\p{L}\p{N}])/giu, " "],
];

function canonicalizeRegionalDialect(text: string): string {
  let out = stripPunctuationAndLower(text);
  for (const [re, rep] of DIALECT_PHRASE_CANONICAL_PAIRS) {
    out = out.replace(re, rep);
  }
  return out.replace(/\bnghìn\s+nghìn\b/gu, "nghìn").replace(/\s+/g, " ").trim();
}

const QUANTITATIVE_TOKEN_GLOBAL_REGEX =
  /(?:\d+|(?<![\p{L}\p{N}])(?:không|linh|lẻ|một|mốt|hai|ba|bốn|tư|năm|lăm|nhăm|sáu|bảy|bẩy|tám|chín|mười|mươi|mưới|hăm|chục|trăm|chăm|nghìn|ngàn|nghình|ngình|ngìn|ngàng|triệu|chiệu|trịu|triêu|cành|xị|lít|củ|chai|ca|k|rưỡi|rưởi|nửa)(?![\p{L}\p{N}]))/giu;

function countQuantitativeTokens(text: string): number {
  return (text.match(QUANTITATIVE_TOKEN_GLOBAL_REGEX) ?? []).length;
}

function extractDigitGroups(text: string): string[] {
  return text.match(/\d+/g) ?? [];
}

function computeLevenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Uint16Array(b.length + 1);
  const curr = new Uint16Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    prev.set(curr);
  }
  return prev[b.length];
}

/**
 * Xác thực gợi ý khôi phục âm vị (`suggested_transcript`) qua 4 cổng an toàn:
 * 1. Khác biệt thực sự (không chỉ khác hoa/thường hoặc dấu câu).
 * 2. Bảo toàn phương ngữ Bắc - Trung - Nam hợp lệ (không gợi ý dịch phương ngữ sang từ phổ thông).
 * 3. Hallucination Guard: cấm bịa thêm số tiền khi câu gốc không có số/lượng từ, cấm đổi chữ số rõ ràng.
 * 4. Tương đồng âm vị (độ lệch số từ <= 2 và khoảng cách chỉnh sửa ký tự trong ngưỡng cho phép).
 */
export function validateSuggestedTranscript(
  rawTranscript: string,
  candidateSuggestion: string | null | undefined
): string | null {
  if (!candidateSuggestion) return null;
  const cleanedCandidate = candidateSuggestion.trim().replace(/\s+/g, " ");
  if (cleanedCandidate.length < 2 || cleanedCandidate.length > 300) {
    return null;
  }

  const rawNorm = stripPunctuationAndLower(rawTranscript);
  const candNorm = stripPunctuationAndLower(cleanedCandidate);
  if (!rawNorm || !candNorm || rawNorm === candNorm) {
    return null;
  }

  // Guard 2: Nếu chỉ khác từ phương ngữ hợp lệ / đại từ nhân xưng -> không hiển thị "Ý bạn là"
  if (canonicalizeRegionalDialect(rawNorm) === canonicalizeRegionalDialect(candNorm)) {
    return null;
  }

  // Guard 3: Chặn tuyệt đối ảo giác bịa số tiền hoặc thay đổi nhóm chữ số (INV-02)
  const rawQuantCount = countQuantitativeTokens(rawNorm);
  const candQuantCount = countQuantitativeTokens(candNorm);
  if (rawQuantCount === 0 && candQuantCount > 0) {
    return null;
  }

  const rawDigits = extractDigitGroups(rawNorm);
  const candDigits = extractDigitGroups(candNorm);
  if (rawDigits.join(",") !== candDigits.join(",")) {
    return null;
  }

  // Guard 4: Kiểm tra độ tương đồng âm vị & độ dài câu
  const rawWords = rawNorm.split(" ").filter(Boolean);
  const candWords = candNorm.split(" ").filter(Boolean);
  if (candWords.length > rawWords.length && candQuantCount > rawQuantCount) {
    return null;
  }
  if (Math.abs(candWords.length - rawWords.length) > 2) {
    return null;
  }

  const maxAllowedDistance = Math.max(4, Math.ceil(rawNorm.length * 0.42));
  const dist = computeLevenshteinDistance(rawNorm, candNorm);
  if (dist > maxAllowedDistance) {
    return null;
  }

  return cleanedCandidate;
}

/**
 * Kết hợp khôi phục âm vị tất định (Layer 1, 0ms) và gợi ý ngữ cảnh từ LLM (Layer 2),
 * luôn đi qua cổng kiểm chứng `validateSuggestedTranscript`.
 */
export function resolvePhoneticSuggestion(
  rawTranscript: string,
  llmSuggestion?: string | null
): string | null {
  const layer1 = restoreVietnameseTranscript(rawTranscript);
  const validLayer1 = layer1.changed
    ? validateSuggestedTranscript(rawTranscript, layer1.restored)
    : null;

  const validLlm = validateSuggestedTranscript(rawTranscript, llmSuggestion);

  if (validLlm && validLayer1) {
    // Nếu cả 2 hợp lệ: kiểm tra xem bản LLM có sót lỗi âm vị mà Layer 1 bắt được hay không;
    // chạy Layer 1 trên bản LLM để hợp nhất cả sửa lỗi từ điển lẫn từ vựng mở.
    const merged = restoreVietnameseTranscript(validLlm).restored;
    return validateSuggestedTranscript(rawTranscript, merged) ?? validLayer1;
  }

  return validLlm ?? validLayer1;
}

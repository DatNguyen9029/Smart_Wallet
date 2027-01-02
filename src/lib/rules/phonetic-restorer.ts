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
  "mưi",
  "hăm",
  "hai",
  "ba",
  "bốn",
  "bổn",
  "năm",
  "sáu",
  "xáu",
  "bảy",
  "bẩy",
  "bẫy",
  "bãy",
  "tám",
  "chín",
  "chính",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
]);

const PHONETIC_RULES: readonly ContextualPhoneticRule[] = [
  // 1. Giới từ / động từ chỉ chi phí trước cụm số: "hệt hai mưới" -> "hết hai mưới"
  {
    id: "het_before_number",
    pattern:
      /(?<![\p{L}\p{N}])(hệt|hếch)(?=\s+(?:\d+|một|hai|ba|bốn|bổn|năm|lăm|sáu|xáu|bảy|bẩy|bẫy|bãy|tám|chín|chính|mười|mươi|mưới|mưi|hăm|chục|chụt|trục|trăm|chăm|triệu|chiệu|trịu|triêu|củ|chai|xị|sị|lít|nửa|mấy|vài))(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "hết"),
  },

  // 2. Lỗi thanh điệu & phụ âm số đếm / đơn vị tiền tệ (bao gồm biến thể phát âm L2, r/g & l/n)
  {
    id: "cardinal_phonetic_l2",
    pattern:
      /(?<![\p{L}\p{N}])(xáu|bẫy|bãy|bổn)(?=\s+(?:mươi|mưới|mưi|mười|chục|chụt|trục|trăm|chăm|nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|triệu|chiệu|trịu|triêu|củ|chai|xị|sị|lít|cành|ca|k|lăm|nhăm)(?![\p{L}\p{N}]))/giu,
    replace: (m, word) => {
      const lower = word.toLowerCase();
      if (lower === "xáu") return matchCaseFirst(m, "sáu");
      if (lower === "bẫy" || lower === "bãy") return matchCaseFirst(m, "bảy");
      return matchCaseFirst(m, "bốn");
    },
  },
  {
    id: "chinh_before_scale_l2",
    pattern:
      /(?<![\p{L}\p{N}])chính(?=\s+(?:mươi|mưới|mưi|mười|chục|chụt|trục|trăm|chăm|nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|triệu|chiệu|trịu|triêu|củ|chai|xị|sị|lít|cành|ca|k|lăm|nhăm)(?![\p{L}\p{N}]))/giu,
    replace: (m) => matchCaseFirst(m, "chín"),
  },
  {
    id: "chinh_after_tens_l2",
    pattern:
      /(?<![\p{L}\p{N}])(mười|mươi|mưới|mưi|hăm|linh|lẻ)\s+chính(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} chín`,
  },
  {
    id: "lam_before_scale",
    pattern:
      /(?<![\p{L}\p{N}])lăm(?=\s+(?:mươi|mưới|mưi|mười|chục|chụt|trục|trăm|chăm)(?![\p{L}\p{N}]))/giu,
    replace: (m) => matchCaseFirst(m, "năm"),
  },
  {
    id: "lam_standalone_before_unit",
    pattern:
      /(?:(^|[,;:!?.]\s+)(lăm)|(?<![\p{L}\p{N}])([\p{L}\p{N}]+)(\s+)(lăm))(?=\s+(?:nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|triệu|chiệu|trịu|triêu|củ|chai|xị|sị|lít|cành|ca|k)(?![\p{L}\p{N}]))/giu,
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
      /(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)\s+(?:mưới|mưi|mười)(?![\p{L}\p{N}])/giu,
    replace: (_m, tens) => `${tens} mươi`,
  },
  {
    id: "muoi_before_unit",
    pattern:
      /(?<![\p{L}\p{N}])(?:mưới|mưi)\s+(mốt|hai|ba|bốn|tư|lăm|nhăm|sáu|bảy|tám|chín|nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn)(?![\p{L}\p{N}])/giu,
    replace: (m, tail) => matchCaseFirst(m, `mươi ${tail.toLowerCase()}`),
  },
  {
    id: "truc_tens_l2",
    pattern:
      /(?<![\p{L}\p{N}])(một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)\s+(?:trục|chụt)(?=\s+(?:nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|bạc|rưỡi|rưởi|gưỡi|gưởi|đồng|k|ca|cành)|$)(?![\p{L}\p{N}])/giu,
    replace: (_m, digit) => `${digit} chục`,
  },
  {
    id: "chut_standalone_before_unit_l2",
    pattern:
      /(?<![\p{L}\p{N}])(?:trục|chụt)\s+(nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|bạc|rưỡi|rưởi|gưỡi|gưởi)(?![\p{L}\p{N}])/giu,
    replace: (m, tail) => matchCaseFirst(m, `chục ${tail}`),
  },
  {
    id: "ram_after_tens",
    pattern: /(?<![\p{L}\p{N}])(mười|mươi|hăm)\s+răm(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} lăm`,
  },
  {
    id: "cham_hundred_l2",
    pattern:
      /(?<![\p{L}\p{N}])(một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)\s+chăm(?=\s+(?:linh|lẻ|mốt|tư|rưỡi|rưởi|gưỡi|gưởi|mười|mươi|mưới|mưi|hai|ba|bốn|năm|sáu|bảy|tám|chín|nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|đồng|bạc|k|ca|cành)|$)(?![\p{L}\p{N}])/giu,
    replace: (_m, digit) => `${digit} trăm`,
  },
  {
    id: "nghin_phonetic",
    pattern: /(?<![\p{L}\p{N}])(nghình|ngình|ngìn)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "nghìn"),
  },
  {
    id: "nhin_after_number",
    pattern:
      /(?<![\p{L}\p{N}])(\d+|một|mốt|hai|ba|bốn|tư|năm|lăm|nhăm|sáu|bảy|bẩy|tám|chín|mười|mươi|chục|trăm)\s+nhìn(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} nghìn`,
  },
  {
    id: "ngan_phonetic",
    pattern: /(?<![\p{L}\p{N}])(?:ngàng|nghàn)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "ngàn"),
  },
  {
    id: "si_slang_l2",
    pattern:
      /(?<![\p{L}\p{N}])(\d+|một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín|nửa|mấy|vài)\s+sị(?=\s+(?:rưỡi|rưởi|gưỡi|gưởi|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín|bạc|lận|luôn|rồi|nha|nhé)|[,.;:!?]|$)(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} xị`,
  },
  {
    id: "trieu_l2",
    pattern:
      /(?<![\p{L}\p{N}])(\d+|một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín|mười|mươi|chục|trăm|nửa)\s+(chiệu|trịu|triêu)(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} triệu`,
  },
  {
    id: "ruoi_tonal_and_mekong_g",
    pattern:
      /(?<![\p{L}\p{N}])(trăm|triệu|nghìn|ngàn|chục|củ|chai|xị|lít)\s+(?:rưởi|gưỡi|gưởi)(?![\p{L}\p{N}])/giu,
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
      /(?<![\p{L}\p{N}])(?:đồ\s+săng|đổ\s+săng|độ\s+xăng|độ\s+săng|đổ\s+xăn|đổ\s+săn|đổ\s+xang|độ\s+xang|đồ\s+xăng)(?!\s+đan(?![\p{L}\p{N}]))(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "đổ xăng"),
  },
  {
    id: "bom_tien_cay_xang",
    pattern:
      /(?<![\p{L}\p{N}])(bơm|châm|mua|tiền|cây|trạm)\s+(?:săng|xang)(?![\p{L}\p{N}])/giu,
    replace: (_m, head) => `${head} xăng`,
  },
  {
    id: "pho_bo",
    pattern:
      /(?<![\p{L}\p{N}])(?:phở\s+bọ|phỡ\s+bò|phở\s+bồ|phỡ\s+bọ|phợ\s+bò|pở\s+bò)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "phở bò"),
  },
  {
    id: "an_pho",
    pattern: /(?<![\p{L}\p{N}])ăn\s+(?:phỡ|phợ|pở)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "ăn phở"),
  },
  {
    id: "an_xoi_lau_l2",
    pattern: /(?<![\p{L}\p{N}])ăn\s+(sôi|nẩu)(?![\p{L}\p{N}])/giu,
    replace: (m, dish) =>
      matchCaseFirst(m, dish.toLowerCase() === "sôi" ? "ăn xôi" : "ăn lẩu"),
  },
  {
    id: "bun_bo",
    pattern: /(?<![\p{L}\p{N}])(?:bún\s+bọ|bún\s+bồ|búng\s+bò)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bún bò"),
  },
  {
    id: "bun_rieu",
    pattern: /(?<![\p{L}\p{N}])bún\s+(?:riu|giêu)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bún riêu"),
  },
  {
    id: "bun_cha",
    pattern: /(?<![\p{L}\p{N}])bún\s+(?:chã|chạ)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bún chả"),
  },
  {
    id: "hu_tieu",
    pattern:
      /(?<![\p{L}\p{N}])(?:hủ\s+tíu|hũ\s+tiếu|hũ\s+tíu|hụ\s+tiếu)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "hủ tiếu"),
  },
  {
    id: "banh_mi",
    pattern: /(?<![\p{L}\p{N}])bánh\s+(?:mỉ|mị)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "bánh mì"),
  },
  {
    id: "tra_sua",
    pattern:
      /(?<![\p{L}\p{N}])(?:trà\s+sửa|trà\s+sựa|chà\s+sữa|chà\s+sửa|chà\s+sựa)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "trà sữa"),
  },
  {
    id: "ca_phe",
    pattern: /(?<![\p{L}\p{N}])cà\s+(?:phế|phề|pê)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "cà phê"),
  },
  {
    id: "nuoc_mia",
    pattern: /(?<![\p{L}\p{N}])nước\s+mĩa(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "nước mía"),
  },
  {
    id: "gui_xe",
    pattern:
      /(?<![\p{L}\p{N}])(?:gữi\s+xe|gựi\s+xe|gửi\s+se|gởi\s+se|gữi\s+se|gựi\s+se)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "gửi xe"),
  },
  {
    id: "sua_xe_phonetic",
    pattern: /(?<![\p{L}\p{N}])(?:xửa|sữa|sựa)\s+(?:xe|se)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "sửa xe"),
  },
  {
    id: "rua_xe_phonetic",
    pattern: /(?<![\p{L}\p{N}])(?:gửa|rựa)\s+(?:xe|se)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "rửa xe"),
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
    pattern: /(?<![\p{L}\p{N}])tiền\s+(?:nược|lước)(?![\p{L}\p{N}])/giu,
    replace: (m) => matchCaseFirst(m, "tiền nước"),
  },
  {
    id: "lap_tien_l2",
    pattern:
      /(?<![\p{L}\p{N}])lạp\s+(tiền|thẻ|điện\s+thoại|data|4g|5g)(?![\p{L}\p{N}])/giu,
    replace: (m, tail) => matchCaseFirst(m, `nạp ${tail}`),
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
  [/(?<![\p{L}\p{N}])(?:sáng ni|hồi sáng ni|từ sáng giờ|hồi sáng giờ|sáng giờ)(?![\p{L}\p{N}])/giu, "sáng nay"],
  [/(?<![\p{L}\p{N}])(?:trưa ni|hồi trưa ni|trưa giờ)(?![\p{L}\p{N}])/giu, "trưa nay"],
  [/(?<![\p{L}\p{N}])(?:chiều ni|hồi chiều ni|chiều giờ)(?![\p{L}\p{N}])/giu, "chiều nay"],
  [/(?<![\p{L}\p{N}])(?:tối ni|tối giờ)(?![\p{L}\p{N}])/giu, "tối nay"],
  [/(?<![\p{L}\p{N}])tháng ni(?![\p{L}\p{N}])/giu, "tháng này"],
  [/(?<![\p{L}\p{N}])tuần ni(?![\p{L}\p{N}])/giu, "tuần này"],
  [/(?<![\p{L}\p{N}])năm ni(?![\p{L}\p{N}])/giu, "năm nay"],
  [/(?<![\p{L}\p{N}])bây chừ(?![\p{L}\p{N}])/giu, "bây giờ"],
  [/(?<![\p{L}\p{N}])khi sáng(?![\p{L}\p{N}])/giu, "hồi sáng"],
  [/(?<![\p{L}\p{N}])khi trưa(?![\p{L}\p{N}])/giu, "hồi trưa"],
  [/(?<![\p{L}\p{N}])khi chiều(?![\p{L}\p{N}])/giu, "hồi chiều"],
  [/(?<![\p{L}\p{N}])khi nãy(?![\p{L}\p{N}])/giu, "hồi nãy"],
  [/(?<![\p{L}\p{N}])(?:hôm tê|bữa tê|bữa kia)(?![\p{L}\p{N}])/giu, "hôm kia"],
  [/(?<![\p{L}\p{N}])(?:bữa qua|hồi qua|khi hôm)(?![\p{L}\p{N}])/giu, "hôm qua"],
  [/^qua(?=\s)/iu, "hôm qua"],
  [/(?<![\p{L}\p{N}])(?:hồi hôm|hồi tối|khi tối)(?![\p{L}\p{N}])/giu, "tối qua"],
  [/(?<![\p{L}\p{N}])(?:bữa hổm|hôm hổm|hổm rày)(?![\p{L}\p{N}])/giu, "hôm bữa"],
  [/(?<![\p{L}\p{N}])coi phim(?![\p{L}\p{N}])/giu, "xem phim"],
  [/(?<![\p{L}\p{N}])hớt tóc(?![\p{L}\p{N}])/giu, "cắt tóc"],
  [/(?<![\p{L}\p{N}])vá vỏ(?![\p{L}\p{N}])/giu, "vá lốp"],
  [/(?<![\p{L}\p{N}])vỏ xe(?![\p{L}\p{N}])/giu, "lốp xe"],
  [/(?<![\p{L}\p{N}])ruột xe(?![\p{L}\p{N}])/giu, "săm xe"],
  [/(?<![\p{L}\p{N}])thắng xe(?![\p{L}\p{N}])/giu, "phanh xe"],
  [/(?<![\p{L}\p{N}])(?:ổ|chiếc)\s+bánh\s+(?:mì|mỳ)(?![\p{L}\p{N}])/giu, "cái bánh mì"],
  [/(?<![\p{L}\p{N}])bánh mỳ(?![\p{L}\p{N}])/giu, "bánh mì"],
  [/(?<![\p{L}\p{N}])(?:càfe|cafe|cf)(?![\p{L}\p{N}])/giu, "cà phê"],
  [/(?<![\p{L}\p{N}])(?:gởi|giữ)(?=\s+xe)(?![\p{L}\p{N}])/giu, "gửi"],
  [/(?<![\p{L}\p{N}])gởi(?![\p{L}\p{N}])/giu, "gửi"],
  [/(?<![\p{L}\p{N}])lãnh(?=\s+lương)(?![\p{L}\p{N}])/giu, "nhận"],
  [/(?<![\p{L}\p{N}])dĩa(?![\p{L}\p{N}])/giu, "đĩa"],
  [/(?<![\p{L}\p{N}])(?:tô|(?<!rửa\s)chén)(?![\p{L}\p{N}])/giu, "bát"],
  [/(?<![\p{L}\p{N}])ly(?![\p{L}\p{N}])/giu, "cốc"],
  [/(?<![\p{L}\p{N}])đôi vớ(?![\p{L}\p{N}])/giu, "đôi tất"],
  [/(?<![\p{L}\p{N}])(mua|mấy|vài)\s+vớ(?![\p{L}\p{N}])/giu, "$1 tất"],
  [/(?<![\p{L}\p{N}])áo thun(?![\p{L}\p{N}])/giu, "áo phông"],
  [/(?<![\p{L}\p{N}])quần tây(?![\p{L}\p{N}])/giu, "quần âu"],
  [/(?<![\p{L}\p{N}])nón bảo hiểm(?![\p{L}\p{N}])/giu, "mũ bảo hiểm"],
  [/(?<![\p{L}\p{N}])nhăm(?![\p{L}\p{N}])/giu, "lăm"],
  [/(?<![\p{L}\p{N}])hăm(?=\s+(?:mốt|hai|ba|bốn|tư|lăm|sáu|bảy|tám|chín|nghìn|ngàn|k|ca|cành|bạc))(?![\p{L}\p{N}])/giu, "hai mươi"],
  [/(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+chục\s+rưỡi(?![\p{L}\p{N}])/giu, "$1 mươi lăm nghìn"],
  [/(?<![\p{L}\p{N}])(?:một\s+)?chục\s+rưỡi(?![\p{L}\p{N}])/giu, "mười lăm nghìn"],
  [/(?<![\p{L}\p{N}])một\s+chục(?!\s+(?:nghìn|ngàn|cành|ca|k|bạc))(?![\p{L}\p{N}])/giu, "mười nghìn"],
  [/(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+chục(?!\s+(?:nghìn|ngàn|cành|ca|k|bạc))(?![\p{L}\p{N}])/giu, "$1 mươi nghìn"],
  [/(?<![\p{L}\p{N}])một\s+chục(?![\p{L}\p{N}])/giu, "mười"],
  [/(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+chục(?![\p{L}\p{N}])/giu, "$1 mươi"],
  [/(?<![\p{L}\p{N}])(hai|ba|bốn|năm|sáu|bảy|tám|chín)\s+lăm(?![\p{L}\p{N}])/giu, "$1 mươi lăm"],
  [/(?<![\p{L}])(\d+)\s*(?:ngàn|cành|ca|k)(?![\p{L}\p{N}])/giu, "$1 nghìn"],
  [/(?<![\p{L}])(\d+)\s*tr(?![\p{L}\p{N}])/giu, "$1 triệu"],
  [/(?<![\p{L}\p{N}])(?:ngàn|cành|ca|k)(?![\p{L}\p{N}])/giu, "nghìn"],
  [/(?<![\p{L}\p{N}])(mười|chục|mươi|trăm|nghìn|triệu)\s+bạc(?![\p{L}\p{N}])/giu, "$1 nghìn"],
  [/(?<![\p{L}\p{N}])(?:tôi|mình|em|đồng|vnđ|vnd)(?![\p{L}\p{N}])/giu, " "],
];

const COLLOQUIAL_SPEND_VERB_DETECT_REGEX =
  /(?<![\p{L}\p{N}])(?:múc|hốt|tậu|chốt|đá|quất|xử|xơi|húp|làm\s+(?:tô|bát|chén|ly|cốc|dĩa|đĩa|ổ|suất|phần))(?![\p{L}\p{N}])/iu;

function canonicalizeRegionalDialect(
  text: string,
  collapseColloquialVerbs = false
): string {
  let out = stripPunctuationAndLower(text);
  if (collapseColloquialVerbs) {
    out = out.replace(
      /(?<![\p{L}\p{N}])làm(?=\s+(?:tô|bát|chén|ly|cốc|dĩa|đĩa|ổ|suất|phần)(?![\p{L}\p{N}]))/giu,
      "ăn"
    );
    out = out.replace(
      /(?<![\p{L}\p{N}])(?:múc|hốt|tậu|chốt|đá|quất|xử|xơi|húp|mua|ăn|uống)(?![\p{L}\p{N}])/giu,
      "__spend_verb__"
    );
  }
  for (const [re, rep] of DIALECT_PHRASE_CANONICAL_PAIRS) {
    out = out.replace(re, rep);
  }
  return out.replace(/\bnghìn\s+nghìn\b/gu, "nghìn").replace(/\s+/g, " ").trim();
}

const QUANTITATIVE_TOKEN_GLOBAL_REGEX =
  /(?:\d+|(?<![\p{L}\p{N}])(?:không|linh|lẻ|một|mốt|hai|ba|bốn|bổn|tư|năm|lăm|nhăm|răm|sáu|xáu|bảy|bẩy|bẫy|bãy|tám|chín|chính|mười|mươi|mưới|mưi|hăm|chục|chụt|trục|trăm|chăm|nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|triệu|chiệu|trịu|triêu|cành|xị|sị|lít|củ|chai|ca|k|rưỡi|rưởi|gưỡi|gưởi|nửa)(?![\p{L}\p{N}]))/giu;

const CURRENCY_OR_SCALE_TOKEN_GLOBAL_REGEX =
  /(?:\d{4,}|(?<![\p{L}])\d+\s*(?:k|ca|tr|đ)(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(?:chục|chụt|trục|trăm|chăm|nghìn|ngàn|nghình|ngình|ngìn|nhìn|ngàng|nghàn|triệu|chiệu|trịu|triêu|tr|cành|xị|sị|lít|củ|chai|ca|k|bạc|đồng|vnd|vnđ)(?![\p{L}\p{N}]))/giu;

const CLEAN_CARDINAL_WORD_VALUES: Record<string, number> = {
  không: 0,
  một: 1,
  mốt: 1,
  hai: 2,
  hăm: 2,
  ba: 3,
  bốn: 4,
  tư: 4,
  năm: 5,
  lăm: 5,
  nhăm: 5,
  răm: 5,
  sáu: 6,
  bảy: 7,
  bẩy: 7,
  tám: 8,
  chín: 9,
  mười: 10,
};

function countQuantitativeTokens(text: string): number {
  return (text.match(QUANTITATIVE_TOKEN_GLOBAL_REGEX) ?? []).length;
}

function countCurrencyOrScaleTokens(text: string): number {
  return (text.match(CURRENCY_OR_SCALE_TOKEN_GLOBAL_REGEX) ?? []).length;
}

function extractCleanCardinalSequence(canonicalText: string): number[] {
  const words = canonicalText.split(" ").filter(Boolean);
  const seq: number[] = [];
  for (const w of words) {
    if (Object.prototype.hasOwnProperty.call(CLEAN_CARDINAL_WORD_VALUES, w)) {
      seq.push(CLEAN_CARDINAL_WORD_VALUES[w]);
    }
  }
  return seq;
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

function computeWordLevenshteinDistance(
  aWords: readonly string[],
  bWords: readonly string[]
): number {
  if (aWords.length === 0) return bWords.length;
  if (bWords.length === 0) return aWords.length;

  const prev = new Uint16Array(bWords.length + 1);
  const curr = new Uint16Array(bWords.length + 1);
  for (let j = 0; j <= bWords.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= aWords.length; i += 1) {
    curr[0] = i;
    const aw = aWords[i - 1];
    for (let j = 1; j <= bWords.length; j += 1) {
      const cost = aw === bWords[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev.set(curr);
  }
  return prev[bWords.length];
}

/**
 * Bảo toàn từ phương ngữ hợp lệ của người dùng trong các câu pha trộn vừa có phương ngữ vừa có lỗi âm vị
 * (ví dụ: "Qua ăn cơm sượng hệt hai mưới ngàn" -> "Qua ăn cơm sườn hết hai mươi ngàn",
 * kể cả khi LLM chuẩn hóa thừa thành "Hôm qua ăn cơm sườn hết hai mươi nghìn").
 */
export function preserveRawDialectInSuggestion(
  rawTranscript: string,
  suggestion: string
): string {
  const rawTrimmed = rawTranscript.trim().replace(/\s+/g, " ");
  let out = suggestion.trim().replace(/\s+/g, " ");
  if (!rawTrimmed || !out) return out;

  // 1. Giữ "Qua " ở đầu câu nếu câu gốc bắt đầu bằng "Qua " mà gợi ý đổi thành "Hôm qua "
  const leadingQuaMatch = rawTrimmed.match(/^(qua)\s+/iu);
  if (leadingQuaMatch && /^hôm\s+qua\s+/iu.test(out)) {
    out = out.replace(/^hôm\s+qua(?=\s+)/iu, leadingQuaMatch[1]);
  }

  // 2. Giữ "ngàn" nếu câu gốc dùng họ "ngàn/ngàng/nghàn" mà không dùng "nghìn/nghình/ngình/ngìn"
  const rawHasNganFamily = /(?<![\p{L}\p{N}])(?:ngàn|ngàng|nghàn)(?![\p{L}\p{N}])/iu.test(
    rawTrimmed
  );
  const rawHasNghinFamily =
    /(?<![\p{L}\p{N}])(?:nghìn|nghình|ngình|ngìn|nhìn)(?![\p{L}\p{N}])/iu.test(
      rawTrimmed
    );
  if (rawHasNganFamily && !rawHasNghinFamily) {
    out = out.replace(
      /(?<![\p{L}\p{N}])nghìn(?![\p{L}\p{N}])/giu,
      (m) => matchCaseFirst(m, "ngàn")
    );
  }

  // 3. Giữ các cụm phương ngữ thời gian & từ vựng vùng miền nếu câu gốc dùng đúng từ đó
  const lexicalPreservations: ReadonlyArray<readonly [RegExp, RegExp]> = [
    [/(?<![\p{L}\p{N}])(bữa\s+ni)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+nay(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(hôm\s+ni)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+nay(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(bữa\s+nay)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+nay(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(hôm\s+tê)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+kia(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(bữa\s+tê)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+kia(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(bữa\s+kia)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+kia(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(bữa\s+qua)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+qua(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(hồi\s+qua)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])hôm\s+qua(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(dĩa)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])đĩa(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(hớt\s+tóc)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])cắt\s+tóc(?![\p{L}\p{N}])/iu],
    [/(?<![\p{L}\p{N}])(gởi)(?![\p{L}\p{N}])/iu, /(?<![\p{L}\p{N}])gửi(?![\p{L}\p{N}])/iu],
  ];

  for (const [rawRe, stdRe] of lexicalPreservations) {
    const foundRaw = rawTrimmed.match(rawRe);
    if (foundRaw && !rawTrimmed.match(stdRe)) {
      out = out.replace(stdRe, (m) => matchCaseFirst(m, foundRaw[1].toLowerCase()));
    }
  }

  return out;
}

/**
 * Bộ lọc tất định xác thực gợi ý khôi phục âm vị (`suggested_transcript`) qua 4 cổng an toàn (C-08):
 * 1. Khác biệt thực sự (không chỉ khác hoa/thường hoặc dấu câu).
 * 2. Bảo toàn phương ngữ Bắc - Trung - Nam & khẩu ngữ chi tiêu hợp lệ (không gợi ý dịch phương ngữ sang từ phổ thông).
 * 3. Hallucination Guard (INV-02): cấm bịa thêm số tiền khi câu gốc không có số/lượng từ, cấm đổi chữ số rõ ràng.
 * 4. Tương đồng âm vị (độ lệch số âm tiết <= 2, giới hạn khoảng cách chỉnh sửa âm tiết và ký tự).
 */
export function filterTranscriptSuggestion(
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

  // Guard 2: Nếu chỉ khác từ phương ngữ hợp lệ / khẩu ngữ chi tiêu / đại từ nhân xưng -> không hiển thị "Ý bạn là"
  const hasColloquialVerb = COLLOQUIAL_SPEND_VERB_DETECT_REGEX.test(rawNorm);
  const rawCanonical = canonicalizeRegionalDialect(rawNorm, hasColloquialVerb);
  const candCanonical = canonicalizeRegionalDialect(candNorm, hasColloquialVerb);
  if (rawCanonical === candCanonical) {
    return null;
  }

  // Guard 3: Chặn tuyệt đối ảo giác bịa số tiền, tự chèn đơn vị tiền tệ hoặc tráo đổi số đếm rõ (INV-02)
  const rawQuantCount = countQuantitativeTokens(rawNorm);
  const candQuantCount = countQuantitativeTokens(candNorm);
  if (rawQuantCount === 0 && candQuantCount > 0) {
    return null;
  }

  const rawCurrencyCount = countCurrencyOrScaleTokens(rawNorm);
  const candCurrencyCount = countCurrencyOrScaleTokens(candNorm);
  if (rawCurrencyCount === 0 && (candCurrencyCount > 0 || candQuantCount > rawQuantCount)) {
    return null;
  }

  const rawDigits = extractDigitGroups(rawNorm);
  const candDigits = extractDigitGroups(candNorm);
  if (rawDigits.join(",") !== candDigits.join(",")) {
    return null;
  }

  const rawCardinals = extractCleanCardinalSequence(rawCanonical);
  const candCardinals = extractCleanCardinalSequence(candCanonical);
  if (
    rawCardinals.length > 0 &&
    rawCardinals.length === candCardinals.length &&
    rawCardinals.join(",") !== candCardinals.join(",")
  ) {
    return null;
  }

  // Guard 4: Kiểm tra độ tương đồng âm tiết & ký tự
  const rawWords = rawNorm.split(" ").filter(Boolean);
  const candWords = candNorm.split(" ").filter(Boolean);
  if (rawWords.length === candWords.length) {
    for (let i = 0; i < rawWords.length; i += 1) {
      const rw = rawWords[i];
      const cw = candWords[i];
      if (
        Object.prototype.hasOwnProperty.call(CLEAN_CARDINAL_WORD_VALUES, rw) &&
        Object.prototype.hasOwnProperty.call(CLEAN_CARDINAL_WORD_VALUES, cw) &&
        CLEAN_CARDINAL_WORD_VALUES[rw] !== CLEAN_CARDINAL_WORD_VALUES[cw]
      ) {
        return null;
      }
    }
  }
  if (candWords.length > rawWords.length && candQuantCount > rawQuantCount) {
    return null;
  }
  if (Math.abs(candWords.length - rawWords.length) > 2) {
    return null;
  }

  const maxWordEdits =
    rawWords.length <= 3
      ? rawWords.length
      : Math.max(3, Math.ceil(rawWords.length * 0.55));
  if (computeWordLevenshteinDistance(rawWords, candWords) > maxWordEdits) {
    return null;
  }

  const maxAllowedDistance = Math.max(4, Math.ceil(rawNorm.length * 0.42));
  const dist = computeLevenshteinDistance(rawNorm, candNorm);
  if (dist > maxAllowedDistance) {
    return null;
  }

  return cleanedCandidate;
}

export const validateSuggestedTranscript = filterTranscriptSuggestion;

/**
 * Kết hợp khôi phục âm vị tất định (Layer 1, 0ms) và gợi ý ngữ cảnh từ LLM (Layer 2),
 * luôn bảo toàn phương ngữ hợp lệ của câu gốc và đi qua cổng kiểm chứng `filterTranscriptSuggestion`.
 */
export function resolvePhoneticSuggestion(
  rawTranscript: string,
  llmSuggestion?: string | null
): string | null {
  const layer1 = restoreVietnameseTranscript(rawTranscript);
  const validLayer1 = layer1.changed
    ? filterTranscriptSuggestion(rawTranscript, layer1.restored)
    : null;

  const preservedLlmInput = llmSuggestion
    ? preserveRawDialectInSuggestion(rawTranscript, llmSuggestion)
    : null;
  const validLlm = filterTranscriptSuggestion(rawTranscript, preservedLlmInput);

  if (validLlm && validLayer1) {
    const merged = preserveRawDialectInSuggestion(
      rawTranscript,
      restoreVietnameseTranscript(validLlm).restored
    );
    const hasColloquial = COLLOQUIAL_SPEND_VERB_DETECT_REGEX.test(
      stripPunctuationAndLower(rawTranscript)
    );
    if (
      canonicalizeRegionalDialect(validLayer1, hasColloquial) ===
      canonicalizeRegionalDialect(merged, hasColloquial)
    ) {
      return validLayer1;
    }
    return filterTranscriptSuggestion(rawTranscript, merged) ?? validLayer1;
  }

  return validLlm ?? validLayer1;
}

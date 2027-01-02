/**
 * Chuẩn hóa thời gian xác định phía server theo múi giờ Asia/Ho_Chi_Minh (INV-03).
 * LLM chỉ trả `date_expression`, KHÔNG tự tính YYYY-MM-DD.
 * Hỗ trợ đầy đủ phương ngữ thời gian Bắc - Trung - Nam ("bữa ni", "hôm ni", "hôm tê",
 * "bữa tê", "bữa qua", "qua", "hồi tối", "hồi hôm", "bữa hổm", "hổm rày", "ngày mốt").
 */

export const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

export type DateNormalizationResult =
  | {
      status: "ok";
      transactionDate: string | null;
      dateStatus: "exact" | "unknown";
      warnings: string[];
    }
  | {
      status: "future_blocked";
      errorCode: "FUTURE_DATE_BLOCKED";
      message: string;
    };

const FUTURE_PATTERNS = [
  "ngày mai",
  "sáng mai",
  "trưa mai",
  "chiều mai",
  "tối mai",
  "ngày kia",
  "ngày mốt",
  "bữa mốt",
  "sáng mốt",
  "chiều mốt",
  "tối mốt",
  "tuần sau",
  "tuần tới",
  "tháng sau",
  "tháng tới",
  "năm sau",
  "năm tới",
  "sắp tới",
] as const;

const VAGUE_PAST_PATTERNS = [
  "tuần rồi",
  "tuần trước",
  "tuần qua",
  "tuần tê",
  "tháng rồi",
  "tháng trước",
  "tháng qua",
  "tháng tê",
  "năm ngoái",
  "năm trước",
  "năm qua",
  "năm tê",
  "đầu tháng",
  "giữa tháng",
  "cuối tháng",
  "đầu tuần",
  "cuối tuần trước",
  "hôm bữa",
  "bữa trước",
  "bữa hổm",
  "hôm hổm",
  "hổm rày",
  "đợt trước",
  "đợt rồi",
  "mấy hôm trước",
  "vài hôm trước",
  "dạo này",
  "hồi trước",
  "lâu rồi",
] as const;

const TODAY_PATTERNS = [
  "hôm nay",
  "bữa nay",
  "bữa ni",
  "hôm ni",
  "sáng nay",
  "trưa nay",
  "chiều nay",
  "tối nay",
  "đêm nay",
  "sáng ni",
  "trưa ni",
  "chiều ni",
  "tối ni",
  "đêm ni",
  "sáng giờ",
  "trưa giờ",
  "chiều giờ",
  "tối giờ",
  "hồi sáng giờ",
  "từ sáng giờ",
  "vừa mới",
  "vừa rồi",
  "vừa nãy",
  "mới nãy",
  "ban nãy",
  "lúc nãy",
  "mới đây",
  "mới đóng",
  "mới mua",
  "mới ăn",
  "mới uống",
  "mới trả",
  "mới đổ",
  "vừa đóng",
  "vừa mua",
  "vừa ăn",
  "vừa uống",
  "vừa trả",
  "vừa đổ",
  "bây giờ",
  "bây chừ",
  "nãy",
  "hồi sáng",
  "hồi trưa",
  "hồi chiều",
  "hồi nãy",
  "hồi sáng ni",
  "hồi trưa ni",
  "hồi chiều ni",
  "khi sáng",
  "khi trưa",
  "khi chiều",
  "khi nãy",
  "ban sáng",
  "ban trưa",
  "ban chiều",
  "lúc sáng",
  "lúc trưa",
  "lúc chiều",
  "lúc tối",
  "tháng này",
  "tháng ni",
] as const;

const YESTERDAY_PATTERNS = [
  "hôm qua",
  "bữa qua",
  "hồi qua",
  "hồi hôm",
  "khi hôm",
  "đêm hôm",
  "tối hôm",
  "sáng hôm qua",
  "trưa hôm qua",
  "chiều hôm qua",
  "tối hôm qua",
  "đêm hôm qua",
  "sáng qua",
  "trưa qua",
  "chiều qua",
  "tối qua",
  "đêm qua",
] as const;

const TWO_DAYS_AGO_PATTERNS = [
  "hôm kia",
  "bữa kia",
  "hôm trước nữa",
  "hôm tê",
  "bữa tê",
  "sáng hôm kia",
  "tối hôm kia",
  "sáng bữa kia",
  "tối bữa kia",
  "sáng hôm tê",
  "tối hôm tê",
  "sáng bữa tê",
  "tối bữa tê",
] as const;

const WEEKDAY_PATTERNS: ReadonlyArray<{
  isoDow: number;
  aliases: readonly string[];
}> = [
  { isoDow: 1, aliases: ["thứ hai", "thứ 2", "t2"] },
  { isoDow: 2, aliases: ["thứ ba", "thứ 3", "t3"] },
  { isoDow: 3, aliases: ["thứ tư", "thứ bốn", "thứ 4", "t4"] },
  { isoDow: 4, aliases: ["thứ năm", "thứ 5", "t5"] },
  { isoDow: 5, aliases: ["thứ sáu", "thứ 6", "t6"] },
  { isoDow: 6, aliases: ["thứ bảy", "thứ bẩy", "thứ 7", "t7"] },
  { isoDow: 7, aliases: ["chủ nhật", "chúa nhật", "cn"] },
];

const WEEKDAY_FUTURE_QUALIFIERS = [
  "tuần sau",
  "tuần tới",
  "tới",
  "sau",
] as const;

const WEEKDAY_LAST_WEEK_QUALIFIERS = ["tuần trước", "tuần rồi", "tuần tê"] as const;

const WEEKDAY_THIS_WEEK_QUALIFIERS = ["tuần này", "tuần ni", "này", "ni"] as const;

const WEEKDAY_RECENT_PAST_QUALIFIERS = ["vừa rồi", "vừa qua", "rồi"] as const;

function getIsoWeekday(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  const jsDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return jsDow === 0 ? 7 : jsDow;
}

function findMentionedWeekday(expr: string): number | null {
  for (const entry of WEEKDAY_PATTERNS) {
    if (entry.aliases.some((alias) => hasPhrase(expr, alias))) {
      return entry.isoDow;
    }
  }
  return null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasPhrase(text: string, phrase: string): boolean {
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(phrase)}(?![\\p{L}\\p{N}])`,
    "iu"
  );
  return regex.test(text);
}

/**
 * Lấy ngày YYYY-MM-DD tại múi giờ Asia/Ho_Chi_Minh từ timestamp ISO (hoặc hiện tại).
 */
export function getTodayVnDate(isoTimestamp?: string): string {
  const date = isoTimestamp ? new Date(isoTimestamp) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(safeDate);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";

  return `${year}-${month}-${day}`;
}

/**
 * Lấy giờ (0..23) tại múi giờ Asia/Ho_Chi_Minh để xử lý chính xác cụm "hồi tối".
 */
export function getVnHour(isoTimestamp?: string): number {
  const date = isoTimestamp ? new Date(isoTimestamp) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: VN_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).formatToParts(safeDate);

  const rawHour = Number.parseInt(
    parts.find((p) => p.type === "hour")?.value ?? "12",
    10
  );
  if (!Number.isFinite(rawHour)) return 12;
  return rawHour === 24 ? 0 : rawHour;
}

export function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isFutureVnDate(
  isoDate: string,
  referenceIsoTimestamp?: string
): boolean {
  const todayVn = getTodayVnDate(referenceIsoTimestamp);
  return isoDate > todayVn;
}

export function normalizeVietnameseDate(
  dateExpression: string | null,
  capturedAtIso: string
): DateNormalizationResult {
  const todayVn = getTodayVnDate(capturedAtIso);

  if (!dateExpression || !dateExpression.trim()) {
    return {
      status: "ok",
      transactionDate: todayVn,
      dateStatus: "exact",
      warnings: [],
    };
  }

  const expr = dateExpression.toLowerCase().replace(/\s+/g, " ").trim();

  // 1. Chặn biểu thức ngày tương lai (INV-03)
  if (
    FUTURE_PATTERNS.some((p) => hasPhrase(expr, p)) ||
    hasPhrase(expr, "mai")
  ) {
    return {
      status: "future_blocked",
      errorCode: "FUTURE_DATE_BLOCKED",
      message:
        "Không thể ghi nhận giao dịch ở ngày tương lai. Vui lòng chọn ngày hôm nay hoặc trước đó.",
    };
  }

  // 1b. Nhận diện thứ trong tuần tiếng Việt (đặt TRƯỚC VAGUE_PAST để giữ "thứ X tuần trước/rồi")
  const mentionedWeekday = findMentionedWeekday(expr);
  if (mentionedWeekday !== null) {
    if (WEEKDAY_FUTURE_QUALIFIERS.some((q) => hasPhrase(expr, q))) {
      return {
        status: "future_blocked",
        errorCode: "FUTURE_DATE_BLOCKED",
        message:
          "Không thể ghi nhận giao dịch ở ngày tương lai. Vui lòng chọn ngày hôm nay hoặc trước đó.",
      };
    }

    const todayIsoDow = getIsoWeekday(todayVn);
    const mondayOfThisWeek = addDaysToIsoDate(todayVn, -(todayIsoDow - 1));

    if (WEEKDAY_LAST_WEEK_QUALIFIERS.some((q) => hasPhrase(expr, q))) {
      return {
        status: "ok",
        transactionDate: addDaysToIsoDate(
          mondayOfThisWeek,
          -7 + (mentionedWeekday - 1)
        ),
        dateStatus: "exact",
        warnings: [],
      };
    }

    if (WEEKDAY_THIS_WEEK_QUALIFIERS.some((q) => hasPhrase(expr, q))) {
      const candidate = addDaysToIsoDate(
        mondayOfThisWeek,
        mentionedWeekday - 1
      );
      if (candidate > todayVn) {
        return {
          status: "future_blocked",
          errorCode: "FUTURE_DATE_BLOCKED",
          message:
            "Không thể ghi nhận giao dịch ở ngày tương lai. Vui lòng chọn ngày hôm nay hoặc trước đó.",
        };
      }
      return {
        status: "ok",
        transactionDate: candidate,
        dateStatus: "exact",
        warnings: [],
      };
    }

    let diff = (todayIsoDow - mentionedWeekday + 7) % 7;
    if (
      diff === 0 &&
      WEEKDAY_RECENT_PAST_QUALIFIERS.some((q) => hasPhrase(expr, q))
    ) {
      diff = 7;
    }
    return {
      status: "ok",
      transactionDate: addDaysToIsoDate(todayVn, -diff),
      dateStatus: "exact",
      warnings: [],
    };
  }

  // 2. Khoảng thời gian mơ hồ -> date_status = 'unknown', transaction_date = NULL
  if (VAGUE_PAST_PATTERNS.some((p) => hasPhrase(expr, p))) {
    return {
      status: "ok",
      transactionDate: null,
      dateStatus: "unknown",
      warnings: ["DATE_UNKNOWN"],
    };
  }

  // 3. Cụm ngày xác định tương đối
  if (TWO_DAYS_AGO_PATTERNS.some((p) => hasPhrase(expr, p))) {
    return {
      status: "ok",
      transactionDate: addDaysToIsoDate(todayVn, -2),
      dateStatus: "exact",
      warnings: [],
    };
  }

  if (
    YESTERDAY_PATTERNS.some((p) => hasPhrase(expr, p)) ||
    /^(?:lúc\s+)?qua$/iu.test(expr)
  ) {
    return {
      status: "ok",
      transactionDate: addDaysToIsoDate(todayVn, -1),
      dateStatus: "exact",
      warnings: [],
    };
  }

  // "hồi tối" / "khi tối" (không kèm "qua"): nếu nói vào ban ngày (< 18:00 giờ VN) thì tối hôm nay chưa tới
  // nên tất định là tối hôm qua (T-1); nếu nói từ 18:00 trở đi thì là tối hôm nay (T).
  if (hasPhrase(expr, "hồi tối") || hasPhrase(expr, "khi tối")) {
    const vnHour = getVnHour(capturedAtIso);
    return {
      status: "ok",
      transactionDate:
        vnHour < 18 ? addDaysToIsoDate(todayVn, -1) : todayVn,
      dateStatus: "exact",
      warnings: [],
    };
  }

  // 3a. Chỉ nêu buổi trong ngày không kèm "qua/kia/mai" ("sáng", "buổi sáng", "ăn sáng", "trưa", "chiều", "tối") -> hôm nay
  if (
    /^(?:buổi\s+|ăn\s+)?(?:sáng|trưa|chiều|tối|đêm)$/iu.test(expr)
  ) {
    return {
      status: "ok",
      transactionDate: todayVn,
      dateStatus: "exact",
      warnings: [],
    };
  }

  if (TODAY_PATTERNS.some((p) => hasPhrase(expr, p))) {
    return {
      status: "ok",
      transactionDate: todayVn,
      dateStatus: "exact",
      warnings: [],
    };
  }

  const currentYear = Number.parseInt(todayVn.slice(0, 4), 10);
  const currentMonth = Number.parseInt(todayVn.slice(5, 7), 10);

  // 3b. Cụm chỉ nêu tên tháng dương lịch ("tháng 12", "tháng mười hai", "tháng giêng", "tháng chạp")
  // không kèm ngày cụ thể: nếu trùng tháng hiện tại của capturedAt thì tương đương "tháng này" (ghi nhận hôm nay);
  // nếu thuộc tháng tương lai thì chặn; nếu thuộc tháng đã qua thì để unknown vì không rõ ngày nào trong tháng đó.
  const MONTH_NAME_MAP: Record<string, number> = {
    "1": 1,
    "01": 1,
    "một": 1,
    "giêng": 1,
    "2": 2,
    "02": 2,
    "hai": 2,
    "3": 3,
    "03": 3,
    "ba": 3,
    "4": 4,
    "04": 4,
    "bốn": 4,
    "tư": 4,
    "5": 5,
    "05": 5,
    "năm": 5,
    "6": 6,
    "06": 6,
    "sáu": 6,
    "7": 7,
    "07": 7,
    "bảy": 7,
    "bẩy": 7,
    "8": 8,
    "08": 8,
    "tám": 8,
    "9": 9,
    "09": 9,
    "chín": 9,
    "10": 10,
    "mười": 10,
    "11": 11,
    "mười một": 11,
    "12": 12,
    "mười hai": 12,
    "chạp": 12,
  };
  const monthOnlyMatch = expr.match(
    /^tháng\s+(mười\s+hai|mười\s+một|mười|một|giêng|hai|ba|bốn|tư|năm|sáu|bảy|bẩy|tám|chín|chạp|0?[1-9]|1[0-2])(?:\s+(?:năm\s+)?(\d{4}))?$/iu
  );
  if (monthOnlyMatch) {
    const monthKey = monthOnlyMatch[1].toLowerCase().replace(/\s+/g, " ");
    const m = MONTH_NAME_MAP[monthKey];
    const y = monthOnlyMatch[2]
      ? Number.parseInt(monthOnlyMatch[2], 10)
      : currentYear;
    if (m) {
      if (y > currentYear || (y === currentYear && m > currentMonth)) {
        return {
          status: "future_blocked",
          errorCode: "FUTURE_DATE_BLOCKED",
          message:
            "Không thể ghi nhận giao dịch ở tháng tương lai. Vui lòng chọn ngày hôm nay hoặc trước đó.",
        };
      }
      if (y === currentYear && m === currentMonth) {
        return {
          status: "ok",
          transactionDate: todayVn,
          dateStatus: "exact",
          warnings: [],
        };
      }
      return {
        status: "ok",
        transactionDate: null,
        dateStatus: "unknown",
        warnings: ["DATE_UNKNOWN"],
      };
    }
  }

  // 4. Ngày tuyệt đối: YYYY-MM-DD
  const isoMatch = expr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = Number.parseInt(isoMatch[1], 10);
    const m = Number.parseInt(isoMatch[2], 10);
    const d = Number.parseInt(isoMatch[3], 10);
    if (isValidCalendarDate(y, m, d)) {
      const candidate = formatIsoDate(y, m, d);
      if (candidate > todayVn) {
        return {
          status: "future_blocked",
          errorCode: "FUTURE_DATE_BLOCKED",
          message:
            "Không thể ghi nhận giao dịch ở ngày tương lai. Vui lòng chọn ngày hợp lệ.",
        };
      }
      return {
        status: "ok",
        transactionDate: candidate,
        dateStatus: "exact",
        warnings: [],
      };
    }
  }

  // 5. Ngày dd/mm(/yyyy) hoặc "ngày dd tháng mm (năm yyyy)"
  const slashMatch = expr.match(/(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?/);
  const viMatch = expr.match(
    /(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+năm\s+(\d{4}))?/
  );
  const matched = slashMatch ?? viMatch;

  if (matched) {
    const d = Number.parseInt(matched[1], 10);
    const m = Number.parseInt(matched[2], 10);
    const y = matched[3] ? Number.parseInt(matched[3], 10) : currentYear;

    if (!isValidCalendarDate(y, m, d)) {
      return {
        status: "ok",
        transactionDate: null,
        dateStatus: "unknown",
        warnings: ["DATE_UNKNOWN"],
      };
    }

    const candidate = formatIsoDate(y, m, d);
    if (candidate > todayVn) {
      return {
        status: "future_blocked",
        errorCode: "FUTURE_DATE_BLOCKED",
        message:
          "Không thể ghi nhận giao dịch ở ngày tương lai. Vui lòng chọn ngày hôm nay hoặc trước đó.",
      };
    }

    return {
      status: "ok",
      transactionDate: candidate,
      dateStatus: "exact",
      warnings: [],
    };
  }

  // 6. Không nhận diện được biểu thức ngày -> an toàn để unknown thay vì đoán bừa
  return {
    status: "ok",
    transactionDate: null,
    dateStatus: "unknown",
    warnings: ["DATE_UNKNOWN"],
  };
}

/**
 * Danh mục biểu tượng (icon) chuẩn cho Ví Thông Minh — chỉ dùng Lucide icons có sẵn.
 * Phục vụ cả 12 danh mục mặc định lẫn bộ chọn icon khi người dùng/admin tạo danh mục mới.
 */

export type CategoryIconGroup = "expense" | "lifestyle" | "income";

export const CATEGORY_ICON_KEYS = [
  "utensils",
  "coffee",
  "pizza",
  "car",
  "bike",
  "plane",
  "shopping-bag",
  "shirt",
  "smartphone",
  "zap",
  "wifi",
  "home",
  "wrench",
  "heart-pulse",
  "dumbbell",
  "graduation-cap",
  "book-open",
  "film",
  "gamepad-2",
  "music",
  "paw-print",
  "baby",
  "sparkles",
  "heart",
  "wallet",
  "credit-card",
  "tag",
  "banknote",
  "gift",
  "piggy-bank",
  "briefcase",
  "trending-up",
  "coins",
  "hand-coins",
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export interface CategoryIconMeta {
  key: CategoryIconKey;
  label: string;
  group: CategoryIconGroup;
  bgClass: string;
  textClass: string;
  ringClass: string;
  accentHex: string;
  keywords: readonly string[];
}

export const CATEGORY_ICON_ITEMS: readonly CategoryIconMeta[] = [
  // Chi tiêu thiết yếu
  {
    key: "utensils",
    label: "Ăn uống",
    group: "expense",
    bgClass: "bg-orange-50",
    textClass: "text-orange-600",
    ringClass: "ring-orange-200",
    accentHex: "#ea580c",
    keywords: ["ăn", "phở", "bún", "cơm", "bữa", "nhà hàng", "lẩu", "ăn uống"],
  },
  {
    key: "coffee",
    label: "Cà phê / Trà sữa",
    group: "expense",
    bgClass: "bg-amber-50",
    textClass: "text-amber-700",
    ringClass: "ring-amber-200",
    accentHex: "#b45309",
    keywords: ["cà phê", "cafe", "coffee", "trà", "trà sữa", "nước", "highlands"],
  },
  {
    key: "pizza",
    label: "Đồ ăn nhanh",
    group: "expense",
    bgClass: "bg-rose-50",
    textClass: "text-rose-600",
    ringClass: "ring-rose-200",
    accentHex: "#e11d48",
    keywords: ["pizza", "bánh", "ăn vặt", "snack", "fastfood", "gà rán"],
  },
  {
    key: "car",
    label: "Di chuyển",
    group: "expense",
    bgClass: "bg-sky-50",
    textClass: "text-sky-600",
    ringClass: "ring-sky-200",
    accentHex: "#0284c7",
    keywords: ["xe", "taxi", "grab", "xăng", "ô tô", "di chuyển", "giao thông"],
  },
  {
    key: "bike",
    label: "Xe máy / Đạp xe",
    group: "expense",
    bgClass: "bg-cyan-50",
    textClass: "text-cyan-700",
    ringClass: "ring-cyan-200",
    accentHex: "#0e7490",
    keywords: ["xe máy", "xe đạp", "gửi xe", "sửa xe", "nhớt", "vá vỏ"],
  },
  {
    key: "plane",
    label: "Du lịch / Vé",
    group: "expense",
    bgClass: "bg-indigo-50",
    textClass: "text-indigo-600",
    ringClass: "ring-indigo-200",
    accentHex: "#4f46e5",
    keywords: ["du lịch", "máy bay", "bay", "khách sạn", "vé", "trip", "travel"],
  },
  {
    key: "shopping-bag",
    label: "Mua sắm",
    group: "expense",
    bgClass: "bg-pink-50",
    textClass: "text-pink-600",
    ringClass: "ring-pink-200",
    accentHex: "#db2777",
    keywords: ["mua", "mua sắm", "shopee", "lazada", "siêu thị", "tạp hóa"],
  },
  {
    key: "shirt",
    label: "Thời trang",
    group: "expense",
    bgClass: "bg-fuchsia-50",
    textClass: "text-fuchsia-600",
    ringClass: "ring-fuchsia-200",
    accentHex: "#c026d3",
    keywords: ["áo", "quần", "giày", "dép", "thời trang", "mỹ phẩm", "làm đẹp"],
  },
  {
    key: "smartphone",
    label: "Điện thoại / Tech",
    group: "expense",
    bgClass: "bg-slate-100",
    textClass: "text-slate-700",
    ringClass: "ring-slate-300",
    accentHex: "#334155",
    keywords: ["điện thoại", "laptop", "tai nghe", "phụ kiện", "công nghệ", "4g"],
  },
  {
    key: "zap",
    label: "Hóa đơn & Điện",
    group: "expense",
    bgClass: "bg-yellow-50",
    textClass: "text-yellow-700",
    ringClass: "ring-yellow-200",
    accentHex: "#a16207",
    keywords: ["điện", "hóa đơn", "tiện ích", "nước", "gas", "bill"],
  },
  {
    key: "wifi",
    label: "Internet / Wi-Fi",
    group: "expense",
    bgClass: "bg-blue-50",
    textClass: "text-blue-600",
    ringClass: "ring-blue-200",
    accentHex: "#2563eb",
    keywords: ["wifi", "wi-fi", "internet", "mạng", "cước", "viettel", "vnpt", "fpt"],
  },
  {
    key: "home",
    label: "Nhà ở / Trọ",
    group: "expense",
    bgClass: "bg-teal-50",
    textClass: "text-teal-700",
    ringClass: "ring-teal-200",
    accentHex: "#0f766e",
    keywords: ["nhà", "trọ", "phòng", "thuê", "sinh hoạt", "nội thất", "tiền nhà"],
  },
  {
    key: "wrench",
    label: "Sửa chữa / Bảo trì",
    group: "expense",
    bgClass: "bg-stone-100",
    textClass: "text-stone-700",
    ringClass: "ring-stone-300",
    accentHex: "#44403c",
    keywords: ["sửa", "bảo trì", "bảo dưỡng", "lắp đặt", "đồ nghề"],
  },

  // Đời sống & Cá nhân
  {
    key: "heart-pulse",
    label: "Sức khỏe / Y tế",
    group: "lifestyle",
    bgClass: "bg-red-50",
    textClass: "text-red-600",
    ringClass: "ring-red-200",
    accentHex: "#dc2626",
    keywords: ["sức khỏe", "thuốc", "khám", "bác sĩ", "bệnh viện", "y tế", "bảo hiểm"],
  },
  {
    key: "dumbbell",
    label: "Thể thao / Gym",
    group: "lifestyle",
    bgClass: "bg-emerald-50",
    textClass: "text-emerald-700",
    ringClass: "ring-emerald-200",
    accentHex: "#047857",
    keywords: ["gym", "tập", "thể thao", "bơi", "cầu lông", "yoga", "fitness"],
  },
  {
    key: "graduation-cap",
    label: "Học tập",
    group: "lifestyle",
    bgClass: "bg-indigo-50",
    textClass: "text-indigo-700",
    ringClass: "ring-indigo-200",
    accentHex: "#4338ca",
    keywords: ["học", "học tập", "học phí", "khóa học", "thi", "trường", "đại học"],
  },
  {
    key: "book-open",
    label: "Sách / Tài liệu",
    group: "lifestyle",
    bgClass: "bg-blue-50",
    textClass: "text-blue-700",
    ringClass: "ring-blue-200",
    accentHex: "#1d4ed8",
    keywords: ["sách", "giáo trình", "vở", "photo", "tài liệu", "văn phòng phẩm"],
  },
  {
    key: "film",
    label: "Giải trí / Phim",
    group: "lifestyle",
    bgClass: "bg-violet-50",
    textClass: "text-violet-600",
    ringClass: "ring-violet-200",
    accentHex: "#7c3aed",
    keywords: ["phim", "giải trí", "cgv", "netflix", "xem", "rạp", "concert"],
  },
  {
    key: "gamepad-2",
    label: "Game / Sở thích",
    group: "lifestyle",
    bgClass: "bg-purple-50",
    textClass: "text-purple-600",
    ringClass: "ring-purple-200",
    accentHex: "#9333ea",
    keywords: ["game", "trò chơi", "nạp game", "steam", "ps", "sở thích"],
  },
  {
    key: "music",
    label: "Âm nhạc / Sự kiện",
    group: "lifestyle",
    bgClass: "bg-pink-50",
    textClass: "text-pink-700",
    ringClass: "ring-pink-200",
    accentHex: "#be185d",
    keywords: ["nhạc", "spotify", "karaoke", "hòa nhạc", "loa", "tai nghe"],
  },
  {
    key: "paw-print",
    label: "Thú cưng",
    group: "lifestyle",
    bgClass: "bg-amber-50",
    textClass: "text-amber-600",
    ringClass: "ring-amber-200",
    accentHex: "#d97706",
    keywords: ["thú cưng", "mèo", "chó", "pet", "cát mèo", "thức ăn mèo", "thú y"],
  },
  {
    key: "baby",
    label: "Gia đình / Em bé",
    group: "lifestyle",
    bgClass: "bg-rose-50",
    textClass: "text-rose-500",
    ringClass: "ring-rose-200",
    accentHex: "#f43f5e",
    keywords: ["bé", "con", "em bé", "sữa", "tã", "gia đình", "bố mẹ"],
  },
  {
    key: "sparkles",
    label: "Chăm sóc / Làm đẹp",
    group: "lifestyle",
    bgClass: "bg-fuchsia-50",
    textClass: "text-fuchsia-700",
    ringClass: "ring-fuchsia-200",
    accentHex: "#a21caf",
    keywords: ["cắt tóc", "spa", "skincare", "làm đẹp", "chăm sóc", "mỹ phẩm"],
  },
  {
    key: "heart",
    label: "Hiếu hỉ / Từ thiện",
    group: "lifestyle",
    bgClass: "bg-rose-50",
    textClass: "text-rose-600",
    ringClass: "ring-rose-200",
    accentHex: "#e11d48",
    keywords: ["từ thiện", "ủng hộ", "mừng", "cưới", "tình cảm", "quà"],
  },
  {
    key: "wallet",
    label: "Chi khác",
    group: "lifestyle",
    bgClass: "bg-slate-100",
    textClass: "text-slate-600",
    ringClass: "ring-slate-300",
    accentHex: "#475569",
    keywords: ["chi khác", "khác", "ví", "lặt vặt"],
  },
  {
    key: "credit-card",
    label: "Thẻ / Thanh toán",
    group: "lifestyle",
    bgClass: "bg-zinc-100",
    textClass: "text-zinc-700",
    ringClass: "ring-zinc-300",
    accentHex: "#3f3f46",
    keywords: ["thẻ", "tín dụng", "trả góp", "phí ngân hàng", "subscription"],
  },
  {
    key: "tag",
    label: "Phân loại chung",
    group: "lifestyle",
    bgClass: "bg-teal-50",
    textClass: "text-teal-600",
    ringClass: "ring-teal-200",
    accentHex: "#0d9488",
    keywords: ["tag", "nhãn"],
  },

  // Thu nhập & Tiết kiệm
  {
    key: "banknote",
    label: "Lương & Trợ cấp",
    group: "income",
    bgClass: "bg-emerald-50",
    textClass: "text-emerald-700",
    ringClass: "ring-emerald-200",
    accentHex: "#059669",
    keywords: ["lương", "trợ cấp", "học bổng", "thu nhập", "sinh hoạt phí"],
  },
  {
    key: "gift",
    label: "Thưởng & Quà tặng",
    group: "income",
    bgClass: "bg-amber-50",
    textClass: "text-amber-700",
    ringClass: "ring-amber-200",
    accentHex: "#d97706",
    keywords: ["thưởng", "quà", "lì xì", "tặng", "bonus"],
  },
  {
    key: "piggy-bank",
    label: "Tiết kiệm / Thu khác",
    group: "income",
    bgClass: "bg-teal-50",
    textClass: "text-teal-700",
    ringClass: "ring-teal-200",
    accentHex: "#0f766e",
    keywords: ["tiết kiệm", "thu khác", "tích lũy", "heo đất", "bán lại"],
  },
  {
    key: "briefcase",
    label: "Làm thêm / Freelance",
    group: "income",
    bgClass: "bg-sky-50",
    textClass: "text-sky-700",
    ringClass: "ring-sky-200",
    accentHex: "#0369a1",
    keywords: ["freelance", "làm thêm", "dự án", "part-time", "công việc"],
  },
  {
    key: "trending-up",
    label: "Đầu tư / Lãi suất",
    group: "income",
    bgClass: "bg-green-50",
    textClass: "text-green-700",
    ringClass: "ring-green-200",
    accentHex: "#15803d",
    keywords: ["đầu tư", "cổ phiếu", "lãi", "chứng khoán", "crypto", "lợi nhuận"],
  },
  {
    key: "coins",
    label: "Hoàn tiền / Cashback",
    group: "income",
    bgClass: "bg-lime-50",
    textClass: "text-lime-700",
    ringClass: "ring-lime-200",
    accentHex: "#4d7c0f",
    keywords: ["hoàn tiền", "cashback", "xu", "giảm giá", "chiết khấu"],
  },
  {
    key: "hand-coins",
    label: "Thu nợ / Cho vay",
    group: "income",
    bgClass: "bg-cyan-50",
    textClass: "text-cyan-700",
    ringClass: "ring-cyan-200",
    accentHex: "#0e7490",
    keywords: ["trả nợ", "thu nợ", "vay", "chia bill", "hoàn trả"],
  },
] as const;

const ICON_META_MAP = new Map<CategoryIconKey, CategoryIconMeta>(
  CATEGORY_ICON_ITEMS.map((item) => [item.key, item])
);

const ICON_KEY_SET = new Set<string>(CATEGORY_ICON_KEYS);

export const DEFAULT_CATEGORY_ICON_BY_NAME: Readonly<Record<string, CategoryIconKey>> = {
  "ăn uống": "utensils",
  "di chuyển": "car",
  "mua sắm": "shopping-bag",
  "hóa đơn & tiện ích": "zap",
  "nhà ở & sinh hoạt": "home",
  "sức khỏe": "heart-pulse",
  "học tập": "graduation-cap",
  "giải trí": "film",
  "chi khác": "wallet",
  "lương & trợ cấp": "banknote",
  "thưởng & quà tặng": "gift",
  "thu khác": "piggy-bank",
};

export function isValidCategoryIconKey(value: unknown): value is CategoryIconKey {
  return typeof value === "string" && ICON_KEY_SET.has(value);
}

export function getCategoryIconMeta(key: CategoryIconKey): CategoryIconMeta {
  return ICON_META_MAP.get(key) ?? ICON_META_MAP.get("tag")!;
}

/**
 * Gợi ý icon phù hợp từ tên danh mục tiếng Việt khi người dùng tạo mới.
 */
export function suggestCategoryIconFromName(
  name: string,
  type: "expense" | "income" = "expense"
): CategoryIconKey {
  const normalized = name.trim().toLowerCase();
  if (!normalized) {
    return type === "income" ? "banknote" : "tag";
  }

  const exactDefault = DEFAULT_CATEGORY_ICON_BY_NAME[normalized];
  if (exactDefault) return exactDefault;

  for (const item of CATEGORY_ICON_ITEMS) {
    if (item.keywords.some((kw) => normalized.includes(kw))) {
      return item.key;
    }
  }

  return type === "income" ? "coins" : "tag";
}

/**
 * Ưu tiên icon lưu trong DB -> map 12 danh mục mặc định -> gợi ý theo tên -> fallback tag/banknote.
 */
export function resolveCategoryIconKey(
  icon: string | null | undefined,
  categoryName: string,
  categoryType: "expense" | "income" = "expense"
): CategoryIconKey {
  if (isValidCategoryIconKey(icon)) {
    return icon;
  }
  const normalized = categoryName.trim().toLowerCase();
  const mapped = DEFAULT_CATEGORY_ICON_BY_NAME[normalized];
  if (mapped) {
    return mapped;
  }
  return suggestCategoryIconFromName(categoryName, categoryType);
}

export interface SortableCategoryLike {
  id: string;
  name: string;
  type: "expense" | "income";
  is_default?: boolean;
  sort_order?: number | null;
}

/**
 * Sắp xếp danh mục theo thứ tự ưu tiên cá nhân (từ DB hoặc localStorage).
 * Danh mục chưa có thứ tự nằm sau và xếp theo: type -> is_default -> tên tiếng Việt.
 */
export function sortCategoriesWithOrder<T extends SortableCategoryLike>(
  categories: T[],
  orderMap?: ReadonlyMap<string, number> | Readonly<Record<string, number>>
): T[] {
  const lookupOrder = (cat: T): number => {
    if (orderMap && "get" in orderMap && typeof orderMap.get === "function") {
      const fromMap = orderMap.get(cat.id);
      if (typeof fromMap === "number" && Number.isFinite(fromMap)) return fromMap;
    } else if (orderMap) {
      const rec = orderMap as Readonly<Record<string, number>>;
      if (typeof rec[cat.id] === "number" && Number.isFinite(rec[cat.id])) {
        return rec[cat.id];
      }
    }
    if (typeof cat.sort_order === "number" && Number.isFinite(cat.sort_order)) {
      return cat.sort_order;
    }
    return Number.MAX_SAFE_INTEGER;
  };

  return [...categories].sort((a, b) => {
    const orderA = lookupOrder(a);
    const orderB = lookupOrder(b);
    if (orderA !== orderB) return orderA - orderB;
    if (a.type !== b.type) return a.type === "expense" ? -1 : 1;
    if (Boolean(a.is_default) !== Boolean(b.is_default)) {
      return a.is_default ? -1 : 1;
    }
    return a.name.localeCompare(b.name, "vi");
  });
}

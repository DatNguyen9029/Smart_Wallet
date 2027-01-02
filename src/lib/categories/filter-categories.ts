export interface FilterableCategory {
  id: string;
  name: string;
  type: "expense" | "income";
  icon?: string | null;
}

export type CategoryTypeFilter = "all" | "expense" | "income";

export interface GroupedCategoryResult<T extends FilterableCategory> {
  visible: T[];
  matched: T[];
  expense: T[];
  income: T[];
  showSearch: boolean;
}

/**
 * Chuẩn hóa chuỗi tiếng Việt để tìm nhanh không phân biệt hoa thường và dấu.
 */
export function normalizeViSearch(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Lọc danh mục theo tab loại giao dịch hiện tại và từ khóa tìm nhanh,
 * sau đó gom thành 2 nhóm Chi tiêu / Thu nhập giữ nguyên thứ tự gốc.
 */
export function filterAndGroupCategories<T extends FilterableCategory>(
  categories: readonly T[],
  typeFilter: CategoryTypeFilter = "all",
  searchQuery = "",
  searchThreshold = 8
): GroupedCategoryResult<T> {
  const visible =
    typeFilter === "all"
      ? [...categories]
      : categories.filter((c) => c.type === typeFilter);

  const normalizedQuery = normalizeViSearch(searchQuery);
  const matched = normalizedQuery
    ? visible.filter((c) =>
        normalizeViSearch(c.name).includes(normalizedQuery)
      )
    : visible;

  const expense: T[] = [];
  const income: T[] = [];
  for (const cat of matched) {
    if (cat.type === "income") {
      income.push(cat);
    } else {
      expense.push(cat);
    }
  }

  return {
    visible,
    matched,
    expense,
    income,
    showSearch: visible.length > searchThreshold,
  };
}

/**
 * Kiểm tra xem danh mục đang chọn có còn hợp lệ khi người dùng chuyển tab loại giao dịch không.
 * Nếu không khớp loại mới, trả về "all" để tránh trạng thái lọc rỗng gây hiểu nhầm.
 */
export function resolveCategoryForTypeFilter(
  categories: readonly FilterableCategory[],
  currentCategoryId: string,
  nextType: CategoryTypeFilter
): string {
  if (nextType === "all" || currentCategoryId === "all") {
    return currentCategoryId;
  }
  const current = categories.find((c) => c.id === currentCategoryId);
  if (!current || current.type !== nextType) {
    return "all";
  }
  return currentCategoryId;
}

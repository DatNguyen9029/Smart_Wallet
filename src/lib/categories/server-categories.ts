import type { SupabaseClient } from "@supabase/supabase-js";
import {
  resolveCategoryIconKey,
  sortCategoriesWithOrder,
  type CategoryIconKey,
} from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";

export interface ServerCategoryOption {
  id: string;
  name: string;
  type: "expense" | "income";
  is_default: boolean;
  icon: CategoryIconKey;
  sort_order: number | null;
}

/**
 * Tải danh sách danh mục kèm icon đã resolve và thứ tự cá nhân (RLS),
 * tự động fallback an toàn trước khi migration 0005 được chạy trên Supabase.
 */
export async function loadSortedUserCategories(
  supabase: SupabaseClient | null,
  options?: { type?: "expense" | "income" }
): Promise<ServerCategoryOption[]> {
  if (!supabase) return [];

  let baseQuery = supabase
    .from("categories")
    .select("id, name, type, is_default, icon")
    .order("type", { ascending: true })
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });

  if (options?.type) {
    baseQuery = baseQuery.eq("type", options.type);
  }

  let rows: Array<{
    id: unknown;
    name: unknown;
    type: unknown;
    is_default: unknown;
    icon?: unknown;
  }> = [];

  const [withIconRes, prefsRes] = await Promise.all([
    baseQuery,
    supabase
      .from("user_category_preferences")
      .select("category_id, sort_order"),
  ]);

  if (withIconRes.error) {
    if (!isMissingSchemaFeatureError(withIconRes.error)) {
      return [];
    }
    let fallbackQuery = supabase
      .from("categories")
      .select("id, name, type, is_default")
      .order("type", { ascending: true })
      .order("is_default", { ascending: false })
      .order("name", { ascending: true });

    if (options?.type) {
      fallbackQuery = fallbackQuery.eq("type", options.type);
    }

    const fallbackRes = await fallbackQuery;
    if (fallbackRes.error) {
      return [];
    }
    rows = fallbackRes.data ?? [];
  } else {
    rows = withIconRes.data ?? [];
  }

  const orderMap = new Map<string, number>();
  if (!prefsRes.error && Array.isArray(prefsRes.data)) {
    for (const row of prefsRes.data) {
      orderMap.set(String(row.category_id), Number(row.sort_order));
    }
  }

  const normalized: ServerCategoryOption[] = rows.map((c) => {
    const catType = c.type === "income" ? "income" : "expense";
    const catName = String(c.name);
    const id = String(c.id);
    return {
      id,
      name: catName,
      type: catType,
      is_default: Boolean(c.is_default),
      icon: resolveCategoryIconKey(
        typeof c.icon === "string" ? c.icon : null,
        catName,
        catType
      ),
      sort_order: orderMap.get(id) ?? null,
    };
  });

  return sortCategoriesWithOrder(normalized, orderMap);
}

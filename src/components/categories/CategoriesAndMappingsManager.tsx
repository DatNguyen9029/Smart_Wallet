"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  GripVertical,
  Plus,
  Search,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategoryIconPicker } from "@/components/categories/CategoryIconPicker";
import { CategorySelector } from "@/components/categories/CategorySelector";
import {
  SortableCategoryList,
  type SortableCategoryItem,
} from "@/components/categories/SortableCategoryList";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { ToastBanner, type ToastState } from "@/components/ui/ToastBanner";
import {
  resolveCategoryIconKey,
  sortCategoriesWithOrder,
  suggestCategoryIconFromName,
  type CategoryIconKey,
} from "@/lib/categories/icon-catalog";

const CATEGORY_ORDER_STORAGE_KEY = "smart_wallet_category_order_v1";

interface CategoryItem extends SortableCategoryItem {
  sort_order?: number | null;
}

interface MappingItem {
  id: string;
  match_type: "merchant" | "keyword";
  pattern: string;
  category_id: string;
  category_name: string;
  category_type: "expense" | "income";
  category_icon?: string | null;
  is_default: boolean;
}

function readLocalOrderMap(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CATEGORY_ORDER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return {};
    const map: Record<string, number> = {};
    parsed.forEach((id, idx) => {
      if (typeof id === "string") map[id] = idx;
    });
    return map;
  } catch {
    return {};
  }
}

function writeLocalOrder(orderedIds: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CATEGORY_ORDER_STORAGE_KEY,
      JSON.stringify(orderedIds)
    );
  } catch {
    // Bỏ qua nếu bộ nhớ cục bộ bị chặn
  }
}

export function CategoriesAndMappingsManager() {
  const [tab, setTab] = useState<"categories" | "mappings">("categories");
  const [typeFilter, setTypeFilter] = useState<"all" | "expense" | "income">(
    "all"
  );
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [mappings, setMappings] = useState<MappingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [localOrderMap, setLocalOrderMap] = useState<Record<string, number>>(
    () => readLocalOrderMap()
  );

  // Sheet thêm / sửa danh mục
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<"expense" | "income">("expense");
  const [catIcon, setCatIcon] = useState<CategoryIconKey>("tag");
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [savingCat, setSavingCat] = useState(false);

  // Tab Mapping AI
  const [mappingSearch, setMappingSearch] = useState("");
  const [newMatchType, setNewMatchType] = useState<"merchant" | "keyword">(
    "merchant"
  );
  const [newPattern, setNewPattern] = useState("");
  const [newMapCategoryId, setNewMapCategoryId] = useState("");
  const [savingMap, setSavingMap] = useState(false);
  const [confirmDeleteMapId, setConfirmDeleteMapId] = useState<string | null>(
    null
  );

  const showToast = useCallback(
    (message: string, variant: ToastState["variant"] = "success") => {
      setToast({ message, variant, id: Date.now() });
    },
    []
  );

  const applyCategoryOrder = useCallback(
    (list: CategoryItem[], fallbackMap: Record<string, number>): CategoryItem[] => {
      const hasDbOrder = list.some(
        (c) => typeof c.sort_order === "number" && Number.isFinite(c.sort_order)
      );
      if (hasDbOrder) {
        return sortCategoriesWithOrder(list);
      }
      return sortCategoriesWithOrder(list, fallbackMap);
    },
    []
  );

  const reloadAll = useCallback(
    async (overrideOrderMap?: Record<string, number>) => {
      const [catRes, mapRes] = await Promise.all([
        fetch("/api/categories").then((r) => r.json()),
        fetch("/api/mappings").then((r) => r.json()),
      ]);
      if (catRes?.ok) {
        const list = (catRes.data.categories ?? []) as CategoryItem[];
        const sorted = applyCategoryOrder(
          list,
          overrideOrderMap ?? localOrderMap
        );
        setCategories(sorted);
        if (sorted.length > 0 && !newMapCategoryId) {
          setNewMapCategoryId(sorted[0].id);
        }
      }
      if (mapRes?.ok) {
        setMappings((mapRes.data.mappings ?? []) as MappingItem[]);
      }
    },
    [applyCategoryOrder, localOrderMap, newMapCategoryId]
  );

  useEffect(() => {
    let cancelled = false;
    const savedOrder = readLocalOrderMap();
    Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/mappings").then((r) => r.json()),
    ])
      .then(([catRes, mapRes]) => {
        if (cancelled) return;
        if (catRes?.ok) {
          const list = (catRes.data.categories ?? []) as CategoryItem[];
          const sorted = applyCategoryOrder(list, savedOrder);
          setCategories(sorted);
          if (sorted.length > 0) setNewMapCategoryId(sorted[0].id);
        } else {
          setErrorMsg(catRes?.error?.message ?? "Không tải được danh mục.");
        }
        if (mapRes?.ok) {
          setMappings((mapRes.data.mappings ?? []) as MappingItem[]);
        }
      })
      .catch(() => {
        if (!cancelled)
          setErrorMsg("Không thể tải danh mục và quy tắc phân loại.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyCategoryOrder]);

  const visibleCategories = useMemo(() => {
    if (typeFilter === "all") return categories;
    return categories.filter((c) => c.type === typeFilter);
  }, [categories, typeFilter]);

  const filteredMappings = useMemo(() => {
    const q = mappingSearch.trim().toLowerCase();
    if (!q) return mappings;
    return mappings.filter(
      (m) =>
        m.pattern.toLowerCase().includes(q) ||
        m.category_name.toLowerCase().includes(q) ||
        m.match_type.toLowerCase().includes(q)
    );
  }, [mappings, mappingSearch]);

  const openCreateSheet = () => {
    const initialType = typeFilter === "income" ? "income" : "expense";
    setEditingCat(null);
    setCatName("");
    setCatType(initialType);
    setCatIcon(initialType === "income" ? "banknote" : "tag");
    setIconManuallyPicked(false);
    setErrorMsg(null);
    setSheetOpen(true);
  };

  const openEditSheet = (cat: SortableCategoryItem) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatType(cat.type);
    setCatIcon(resolveCategoryIconKey(cat.icon, cat.name, cat.type));
    setIconManuallyPicked(true);
    setErrorMsg(null);
    setSheetOpen(true);
  };

  const handleCatNameChange = (value: string) => {
    setCatName(value);
    if (!editingCat && !iconManuallyPicked) {
      setCatIcon(suggestCategoryIconFromName(value, catType));
    }
  };

  const handleCatTypeChange = (nextType: "expense" | "income") => {
    setCatType(nextType);
    if (!editingCat && !iconManuallyPicked) {
      setCatIcon(suggestCategoryIconFromName(catName, nextType));
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = catName.trim();
    if (!trimmed) {
      setErrorMsg("Vui lòng nhập tên danh mục.");
      return;
    }

    setSavingCat(true);
    try {
      const url = editingCat
        ? `/api/categories/${editingCat.id}`
        : "/api/categories";
      const method = editingCat ? "PATCH" : "POST";
      const body = editingCat
        ? { name: trimmed, icon: catIcon }
        : { name: trimmed, type: catType, icon: catIcon };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không lưu được danh mục.");
        return;
      }

      setSheetOpen(false);
      setEditingCat(null);
      await reloadAll();
      showToast(
        editingCat
          ? "Đã cập nhật danh mục cá nhân."
          : "Đã thêm danh mục mới với biểu tượng đã chọn."
      );
    } catch {
      setErrorMsg("Lỗi kết nối khi lưu danh mục.");
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không xóa được danh mục.");
        showToast(
          json?.error?.message ?? "Không xóa được danh mục.",
          "error"
        );
        return;
      }
      await reloadAll();
      showToast("Đã xóa danh mục cá nhân.");
    } catch {
      showToast("Lỗi kết nối khi xóa danh mục.", "error");
    }
  };

  const handleReorderVisible = async (visibleNextIds: string[]) => {
    const visibleSet = new Set(visibleNextIds);
    let pointer = 0;
    const mergedIds = categories.map((cat) => {
      if (!visibleSet.has(cat.id)) return cat.id;
      const nextId = visibleNextIds[pointer];
      pointer += 1;
      return nextId;
    });

    const nextMap: Record<string, number> = {};
    mergedIds.forEach((id, idx) => {
      nextMap[id] = idx;
    });

    setLocalOrderMap(nextMap);
    writeLocalOrder(mergedIds);
    setCategories((prev) =>
      sortCategoriesWithOrder(
        prev.map((c) => ({ ...c, sort_order: nextMap[c.id] ?? c.sort_order })),
        nextMap
      )
    );

    try {
      const res = await fetch("/api/categories/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ordered_ids: mergedIds }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        showToast(
          json.data?.persisted === "local_only"
            ? "Đã lưu thứ tự trên thiết bị này."
            : "Đã lưu thứ tự danh mục."
        );
      } else {
        showToast("Đã lưu tạm thứ tự trên thiết bị.", "info");
      }
    } catch {
      showToast("Đã lưu tạm thứ tự trên thiết bị.", "info");
    }
  };

  const handleAddMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newPattern.trim() || !newMapCategoryId) return;

    setSavingMap(true);
    try {
      const res = await fetch("/api/mappings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          match_type: newMatchType,
          pattern: newPattern.trim(),
          category_id: newMapCategoryId,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không thêm được quy tắc.");
        return;
      }
      setNewPattern("");
      await reloadAll();
      showToast("Đã thêm quy tắc phân loại.");
    } finally {
      setSavingMap(false);
    }
  };

  const handleDeleteMapping = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/mappings/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error?.message ?? "Không xóa được quy tắc.", "error");
        return;
      }
      setConfirmDeleteMapId(null);
      await reloadAll();
      showToast("Đã xóa quy tắc phân loại.");
    } catch {
      showToast("Lỗi kết nối khi xóa quy tắc.", "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-vermilion">
            Sổ danh mục
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-ink">
            Danh mục &amp; quy tắc phân loại
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft">
            Kéo thả sắp xếp thứ tự ưu tiên hiển thị &amp; chọn biểu tượng trực
            quan.
          </p>
        </div>
        {tab === "categories" && (
          <button
            id="btn-add-category"
            type="button"
            onClick={openCreateSheet}
            className="t-press inline-flex shrink-0 items-center gap-1 rounded-xl bg-moss px-3.5 py-2 text-xs font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm mới
          </button>
        )}
      </div>

      <SlidingTabs
        ariaLabel="Chuyển mục danh mục và quy tắc phân loại"
        value={tab}
        onChange={setTab}
        items={[
          { value: "categories", label: `Danh mục (${categories.length})` },
          {
            value: "mappings",
            label: `Quy tắc phân loại (${mappings.length})`,
          },
        ]}
      />

      {errorMsg && (
        <p
          role="alert"
          className="t-fade-up rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {errorMsg}
        </p>
      )}

      {loading ? (
        <div className="space-y-2.5">
          <div className="t-skeleton h-10 rounded-xl" />
          <div className="t-skeleton h-16 rounded-2xl" />
          <div className="t-skeleton h-16 rounded-2xl" />
          <div className="t-skeleton h-16 rounded-2xl" />
        </div>
      ) : tab === "categories" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-1.5"
              role="group"
              aria-label="Lọc loại danh mục"
            >
              {(
                [
                  ["all", "Tất cả"],
                  ["expense", "Chi tiêu"],
                  ["income", "Thu nhập"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTypeFilter(key)}
                  className={`t-press rounded-full px-3 py-1 text-xs font-semibold ${
                    typeFilter === key
                      ? "bg-moss text-paper"
                      : "border border-line bg-card text-ink-soft hover:bg-paper-deep/60"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-soft">
              <GripVertical className="h-3.5 w-3.5 text-moss" />
              Giữ &amp; kéo để sắp xếp
            </span>
          </div>

          {visibleCategories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-card/70 p-6 text-center">
              <p className="text-sm font-medium text-ink-soft">
                Chưa có danh mục nào trong nhóm này.
              </p>
              <button
                type="button"
                onClick={openCreateSheet}
                className="t-press mt-3 inline-flex items-center gap-1 rounded-xl bg-moss px-4 py-2 text-xs font-semibold text-paper hover:bg-moss-deep"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo danh mục đầu tiên
              </button>
            </div>
          ) : (
            <SortableCategoryList
              items={visibleCategories}
              onReorder={(nextIds) => void handleReorderVisible(nextIds)}
              onEdit={openEditSheet}
              onDelete={(id) => void handleDeleteCategory(id)}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleAddMapping}
            className="paper-card t-fade-up space-y-3 p-4"
          >
            <p className="font-display flex items-center gap-1.5 text-base font-semibold text-ink">
              <Tags className="h-4 w-4 text-moss" />
              Thêm quy tắc phân loại
            </p>
            <p className="text-[11px] text-ink-soft">
              Quy tắc <strong>Thương hiệu</strong> được ưu tiên trước{" "}
              <strong>Từ khóa</strong> khi phân loại câu nói.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label="Loại quy tắc phân loại"
                value={newMatchType}
                onChange={(e) =>
                  setNewMatchType(
                    e.target.value === "keyword" ? "keyword" : "merchant"
                  )
                }
                className="field-paper px-2.5 py-2 text-xs font-semibold"
              >
                <option value="merchant">Thương hiệu</option>
                <option value="keyword">Từ khóa</option>
              </select>
              <input
                type="text"
                maxLength={80}
                required
                placeholder="vd: Katinat, trà chanh"
                value={newPattern}
                onChange={(e) => setNewPattern(e.target.value)}
                className="field-paper col-span-2 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-ink-soft">
                Phân loại vào danh mục
              </p>
              <CategorySelector
                categories={categories}
                value={newMapCategoryId}
                onChange={setNewMapCategoryId}
                ariaLabel="Chọn danh mục đích cho quy tắc"
              />
            </div>
            <button
              type="submit"
              disabled={savingMap || !newMapCategoryId}
              className="t-press w-full rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-xs hover:bg-moss-deep disabled:opacity-60"
            >
              {savingMap ? "Đang thêm..." : "Thêm quy tắc"}
            </button>
          </form>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <input
              id="mapping-search-input"
              type="search"
              placeholder="Tìm thương hiệu, từ khóa hoặc danh mục..."
              value={mappingSearch}
              onChange={(e) => setMappingSearch(e.target.value)}
              className="field-paper py-2 pr-9 pl-9 text-sm"
            />
            {mappingSearch && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setMappingSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-soft hover:bg-paper-deep hover:text-ink-soft"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <ul className="space-y-2">
            {filteredMappings.length === 0 ? (
              <li className="rounded-2xl border border-dashed border-line bg-card/70 p-5 text-center text-xs text-ink-soft">
                Không tìm thấy quy tắc phân loại phù hợp.
              </li>
            ) : (
              filteredMappings.map((m) => (
                <li
                  key={m.id}
                  className="paper-card t-card-hover flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <CategoryIconBadge
                      icon={m.category_icon}
                      categoryName={m.category_name}
                      categoryType={m.category_type}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            m.match_type === "merchant"
                              ? "bg-teal-50 text-moss ring-1 ring-inset ring-teal-200"
                              : "bg-paper-deep text-ink-soft ring-1 ring-inset ring-line"
                          }`}
                        >
                          {m.match_type === "merchant"
                            ? "Thương hiệu"
                            : "Từ khóa"}
                        </span>
                        <span className="truncate text-sm font-semibold text-ink">
                          {m.pattern}
                        </span>
                      </div>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink-soft">
                        <ArrowRight className="h-3 w-3 text-moss" />
                        <span className="font-medium text-moss">
                          {m.category_name}
                        </span>
                      </p>
                    </div>
                  </div>
                  {m.is_default ? (
                    <span className="shrink-0 text-[10px] font-medium text-ink-soft">
                      Mặc định
                    </span>
                  ) : confirmDeleteMapId === m.id ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteMapping(m.id)}
                      className="t-press shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-paper hover:bg-rose-700"
                    >
                      Xóa?
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Xóa quy tắc ${m.pattern}`}
                      onClick={() => setConfirmDeleteMapId(m.id)}
                      className="t-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      <DraggableBottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingCat ? "Chỉnh sửa danh mục" : "Thêm danh mục cá nhân"}
        subtitle="Chọn biểu tượng trực quan để dễ nhận biết trong báo cáo & giao dịch."
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="t-press w-1/3 rounded-xl border border-line bg-card py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="category-sheet-form"
              disabled={savingCat}
              className="t-press w-2/3 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-xs hover:bg-moss-deep disabled:opacity-60"
            >
              {savingCat
                ? "Đang lưu..."
                : editingCat
                  ? "Lưu thay đổi"
                  : "Tạo danh mục"}
            </button>
          </div>
        }
      >
        <form
          id="category-sheet-form"
          onSubmit={handleSaveCategory}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="category-name-input"
              className="block text-xs font-semibold text-ink-soft"
            >
              Tên danh mục
            </label>
            <input
              id="category-name-input"
              type="text"
              maxLength={60}
              required
              placeholder="Ví dụ: Thú cưng, Cà phê sáng..."
              value={catName}
              onChange={(e) => handleCatNameChange(e.target.value)}
              className="field-paper px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-soft">
              Loại giao dịch
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={Boolean(editingCat)}
                onClick={() => handleCatTypeChange("expense")}
                className={`t-press rounded-xl border py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${
                  catType === "expense"
                    ? "border-rose-500 bg-rose-50 text-rose-700"
                    : "border-line bg-card text-ink-soft"
                }`}
              >
                Chi tiêu
              </button>
              <button
                type="button"
                disabled={Boolean(editingCat)}
                onClick={() => handleCatTypeChange("income")}
                className={`t-press rounded-xl border py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${
                  catType === "income"
                    ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                    : "border-line bg-card text-ink-soft"
                }`}
              >
                Thu nhập
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-soft">
              Chọn biểu tượng có sẵn
            </span>
            <CategoryIconPicker
              value={catIcon}
              onChange={(next) => {
                setIconManuallyPicked(true);
                setCatIcon(next);
              }}
              categoryName={catName}
              categoryType={catType}
            />
          </div>
        </form>
      </DraggableBottomSheet>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

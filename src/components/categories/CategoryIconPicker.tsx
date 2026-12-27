"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import {
  CATEGORY_ICON_ITEMS,
  getCategoryIconMeta,
  suggestCategoryIconFromName,
  type CategoryIconGroup,
  type CategoryIconKey,
} from "@/lib/categories/icon-catalog";
import {
  CategoryIconBadge,
  CategoryIconGlyph,
} from "@/components/categories/CategoryIconBadge";

interface CategoryIconPickerProps {
  value: CategoryIconKey;
  onChange: (next: CategoryIconKey) => void;
  categoryName?: string;
  categoryType?: "expense" | "income";
  showSuggest?: boolean;
}

const GROUP_FILTERS: ReadonlyArray<{ value: "all" | CategoryIconGroup; label: string }> = [
  { value: "all", label: "Tất cả (34)" },
  { value: "expense", label: "Chi tiêu" },
  { value: "lifestyle", label: "Đời sống" },
  { value: "income", label: "Thu nhập" },
];

export function CategoryIconPicker({
  value,
  onChange,
  categoryName = "",
  categoryType = "expense",
  showSuggest = true,
}: CategoryIconPickerProps) {
  const [group, setGroup] = useState<"all" | CategoryIconGroup>("all");
  const selectedMeta = getCategoryIconMeta(value);
  const visibleItems =
    group === "all"
      ? CATEGORY_ICON_ITEMS
      : CATEGORY_ICON_ITEMS.filter((item) => item.group === group);

  const handleAutoSuggest = () => {
    const suggested = suggestCategoryIconFromName(categoryName, categoryType);
    onChange(suggested);
  };

  return (
    <div className="space-y-3">
      {/* Preview + smart suggest */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
        <div className="flex min-w-0 items-center gap-3">
          <CategoryIconBadge
            icon={value}
            categoryName={categoryName || selectedMeta.label}
            categoryType={categoryType}
            size="lg"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">
              {categoryName.trim() || "Tên danh mục mới"}
            </p>
            <p className="text-xs text-slate-500">
              Biểu tượng: <span className="font-semibold text-teal-700">{selectedMeta.label}</span>
            </p>
          </div>
        </div>
        {showSuggest && (
          <button
            type="button"
            onClick={handleAutoSuggest}
            className="t-press inline-flex shrink-0 items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Gợi ý
          </button>
        )}
      </div>

      {/* Group filter pills */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc nhóm biểu tượng">
        {GROUP_FILTERS.map((f) => {
          const active = group === f.value;
          return (
            <button
              key={f.value}
              type="button"
              onClick={() => setGroup(f.value)}
              className={`t-press rounded-full px-3 py-1 text-xs font-semibold ${
                active
                  ? "bg-teal-700 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Curated icon grid */}
      <div className="grid max-h-56 grid-cols-6 gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 sm:grid-cols-7">
        {visibleItems.map((item) => {
          const selected = item.key === value;
          return (
            <button
              key={item.key}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={selected}
              onClick={() => onChange(item.key)}
              className={`t-press flex h-11 w-full items-center justify-center rounded-xl border transition ${
                selected
                  ? `${item.bgClass} ${item.textClass} border-teal-600 ring-2 ring-teal-500/35`
                  : "border-transparent bg-slate-50 text-slate-600 hover:border-slate-200 hover:bg-slate-100"
              }`}
            >
              <CategoryIconGlyph iconKey={item.key} className="h-5 w-5" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

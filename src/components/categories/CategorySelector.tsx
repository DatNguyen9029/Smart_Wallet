"use client";

import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";

export interface CategorySelectorItem {
  id: string;
  name: string;
  type: "expense" | "income";
  icon?: string | null;
}

interface CategorySelectorProps {
  categories: CategorySelectorItem[];
  value: string;
  onChange: (categoryId: string) => void;
  ariaLabel?: string;
}

export function CategorySelector({
  categories,
  value,
  onChange,
  ariaLabel = "Chọn danh mục",
}: CategorySelectorProps) {
  if (categories.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
        Chưa có danh mục phù hợp.
      </p>
    );
  }

  return (
    <div
      className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-3"
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {categories.map((cat) => {
        const selected = cat.id === value;
        return (
          <button
            key={cat.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(cat.id)}
            className={`t-press flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
              selected
                ? "border-teal-600 bg-teal-50/90 text-teal-950 ring-2 ring-teal-500/20"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <CategoryIconBadge
              icon={cat.icon}
              categoryName={cat.name}
              categoryType={cat.type}
              size="xs"
            />
            <span className="min-w-0 truncate text-xs font-semibold">
              {cat.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}

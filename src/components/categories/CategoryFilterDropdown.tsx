"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, LayoutGrid, Search, X } from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";
import {
  filterAndGroupCategories,
  type CategoryTypeFilter,
  type FilterableCategory,
} from "@/lib/categories/filter-categories";

export type CategoryFilterOption = FilterableCategory;

interface CategoryFilterDropdownProps {
  categories: readonly CategoryFilterOption[];
  value: string;
  onChange: (categoryId: string) => void;
  typeFilter?: CategoryTypeFilter;
  ariaLabel?: string;
  id?: string;
  allLabel?: string;
  searchPlaceholder?: string;
  zIndex?: number;
  className?: string;
}

export function CategoryFilterDropdown({
  categories,
  value,
  onChange,
  typeFilter = "all",
  ariaLabel = "Lọc danh mục",
  id,
  allLabel = "Mọi danh mục",
  searchPlaceholder = "Tìm nhanh danh mục...",
  zIndex = 70,
  className = "",
}: CategoryFilterDropdownProps) {
  const listboxId = useId();
  const [search, setSearch] = useState("");
  const [highlightedId, setHighlightedId] = useState<string>("all");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const handleAfterClose = useCallback(() => {
    setSearch("");
  }, []);

  const {
    mounted,
    open,
    rect,
    triggerRef,
    panelRef,
    openPopover,
    closePopover,
    togglePopover,
  } = useAnchoredPopover({
    minWidth: 256,
    preferredMaxHeight: 340,
    onAfterClose: handleAfterClose,
  });

  const grouped = useMemo(
    () => filterAndGroupCategories(categories, typeFilter, search),
    [categories, typeFilter, search]
  );

  const selectedCategory = useMemo(
    () => (value === "all" ? null : categories.find((c) => c.id === value) ?? null),
    [categories, value]
  );

  const isFiltered = selectedCategory !== null;

  // Thứ tự duyệt bàn phím: "all" (khi chưa nhập từ khóa) → Chi tiêu → Thu nhập
  const orderedIds = useMemo(() => {
    const ids: string[] = [];
    if (!search.trim()) {
      ids.push("all");
    }
    for (const c of grouped.expense) ids.push(c.id);
    for (const c of grouped.income) ids.push(c.id);
    return ids;
  }, [grouped.expense, grouped.income, search]);

  const effectiveHighlightedId = orderedIds.includes(highlightedId)
    ? highlightedId
    : orderedIds[0] ?? "";

  const scrollOptionIntoView = (optId: string) => {
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(optId)
        : optId.replace(/"/g, '\\"');
    const btn = panelRef.current?.querySelector<HTMLButtonElement>(
      `button[data-option-id="${escaped}"]`
    );
    btn?.scrollIntoView({ block: "nearest" });
  };

  const handleSelect = (nextId: string) => {
    onChange(nextId);
    closePopover(true);
  };

  const handleToggle = () => {
    if (!open) {
      setSearch("");
      setHighlightedId(value);
    }
    togglePopover();
  };

  const moveHighlight = (delta: 1 | -1) => {
    if (orderedIds.length === 0) return;
    const currentIdx = orderedIds.indexOf(effectiveHighlightedId);
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + delta + orderedIds.length) % orderedIds.length;
    const nextId = orderedIds[nextIdx];
    setHighlightedId(nextId);
    scrollOptionIntoView(nextId);
  };

  const handleNavigationKey = (
    e: React.KeyboardEvent<HTMLButtonElement | HTMLInputElement>
  ) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setSearch("");
        setHighlightedId(value);
        openPopover();
      } else {
        moveHighlight(1);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setSearch("");
        setHighlightedId(value);
        openPopover();
      } else {
        moveHighlight(-1);
      }
      return;
    }

    if (e.key === "Home" && open && orderedIds.length > 0) {
      e.preventDefault();
      setHighlightedId(orderedIds[0]);
      scrollOptionIntoView(orderedIds[0]);
      return;
    }

    if (e.key === "End" && open && orderedIds.length > 0) {
      e.preventDefault();
      const last = orderedIds[orderedIds.length - 1];
      setHighlightedId(last);
      scrollOptionIntoView(last);
      return;
    }

    if (e.key === "Enter" && open && effectiveHighlightedId) {
      e.preventDefault();
      handleSelect(effectiveHighlightedId);
    }
  };

  const renderCategoryItem = (cat: CategoryFilterOption) => {
    const selected = cat.id === value;
    const highlighted = cat.id === effectiveHighlightedId;

    return (
      <li key={cat.id} role="presentation">
        <button
          data-option-id={cat.id}
          type="button"
          role="option"
          aria-selected={selected}
          onMouseEnter={() => setHighlightedId(cat.id)}
          onClick={() => handleSelect(cat.id)}
          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 text-left transition ${
            selected
              ? "bg-teal-50/95 text-moss-deep"
              : highlighted
                ? "bg-paper-deep/70 text-ink"
                : "text-ink hover:bg-paper-deep/60"
          }`}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <CategoryIconBadge
              icon={cat.icon}
              categoryName={cat.name}
              categoryType={cat.type}
              size="xs"
            />
            <span
              className={`min-w-0 flex-1 truncate text-[13px] leading-snug ${
                selected ? "font-semibold" : "font-medium"
              }`}
            >
              {cat.name}
            </span>
          </span>
          {selected && (
            <Check
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-moss"
            />
          )}
        </button>
      </li>
    );
  };

  const listMaxHeight = rect
    ? Math.max(120, rect.maxHeight - (grouped.showSearch ? 52 : 12))
    : 280;

  return (
    <div className={`relative flex items-center ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        onClick={handleToggle}
        onKeyDown={handleNavigationKey}
        className={`field-paper t-press flex min-h-[42px] w-full items-center justify-between gap-2 py-1.5 pl-2.5 text-left transition ${
          isFiltered
            ? "border-moss/65 bg-teal-50/50 pr-15 text-ink"
            : "pr-2.5 text-ink hover:border-slate-400/70"
        } ${open ? "border-moss ring-[3px] ring-moss/15" : ""}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selectedCategory ? (
            <>
              <CategoryIconBadge
                icon={selectedCategory.icon}
                categoryName={selectedCategory.name}
                categoryType={selectedCategory.type}
                size="xs"
              />
              <span className="min-w-0 truncate text-[13px] font-semibold text-ink">
                {selectedCategory.name}
              </span>
              {typeFilter === "all" && (
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                    selectedCategory.type === "income"
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
                      : "bg-rose-50 text-rose-700 ring-rose-200/80"
                  }`}
                >
                  {selectedCategory.type === "income" ? "Thu" : "Chi"}
                </span>
              )}
            </>
          ) : (
            <>
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-paper-deep/90 text-ink-soft ring-1 ring-inset ring-line"
                aria-hidden="true"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 truncate text-[13px] font-medium text-ink">
                {allLabel}
              </span>
            </>
          )}
        </span>

        {!isFiltered && (
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-ink-soft transition-transform duration-150 ${
              open ? "rotate-180 text-moss" : ""
            }`}
          />
        )}
      </button>

      {/* Nút xóa lọc nhanh đặt ngang hàng (không lồng button trong button) */}
      {isFiltered && (
        <div className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          <button
            type="button"
            aria-label="Xóa lọc danh mục"
            title="Quay lại mọi danh mục"
            onClick={() => {
              onChange("all");
              if (open) closePopover(false);
            }}
            className="pointer-events-auto t-press flex h-6 w-6 items-center justify-center rounded-full text-ink-soft hover:bg-moss/12 hover:text-moss-deep"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-moss/80 transition-transform duration-150 ${
              open ? "rotate-180 text-moss" : ""
            }`}
          />
        </div>
      )}

      {mounted &&
        open &&
        rect &&
        createPortal(
          <div
            ref={panelRef}
            data-side={rect.side}
            style={{
              position: "fixed",
              top: rect.top,
              bottom: rect.bottom,
              left: rect.left,
              width: rect.width,
              zIndex,
            }}
            className="t-popover-panel overflow-hidden"
          >
            {grouped.showSearch && (
              <div className="border-b border-line/80 bg-paper/55 px-2.5 py-2">
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    aria-label="Tìm nhanh danh mục"
                    placeholder={searchPlaceholder}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setHighlightedId("");
                    }}
                    onKeyDown={handleNavigationKey}
                    className="field-paper py-1.5 pr-7 pl-8 text-xs"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm danh mục"
                      onClick={() => {
                        setSearch("");
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft hover:bg-paper-deep hover:text-ink"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={{ maxHeight: listMaxHeight }}
              className="t-popover-scroll overflow-y-auto p-1.5"
            >
              {!search.trim() && (
                <div className="mb-1 border-b border-line/70 pb-1">
                  <button
                    data-option-id="all"
                    type="button"
                    role="option"
                    aria-selected={value === "all"}
                    onMouseEnter={() => setHighlightedId("all")}
                    onClick={() => handleSelect("all")}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 text-left transition ${
                      value === "all"
                        ? "bg-teal-50/95 text-moss-deep"
                        : effectiveHighlightedId === "all"
                          ? "bg-paper-deep/70 text-ink"
                          : "text-ink hover:bg-paper-deep/60"
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${
                          value === "all"
                            ? "bg-teal-100/90 text-moss ring-teal-300/80"
                            : "bg-paper-deep/90 text-ink-soft ring-line"
                        }`}
                        aria-hidden="true"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                      </span>
                      <span
                        className={`truncate text-[13px] ${
                          value === "all" ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {allLabel}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[11px] font-medium tabular-nums text-ink-soft">
                        {grouped.visible.length}
                      </span>
                      {value === "all" && (
                        <Check
                          aria-hidden="true"
                          className="h-4 w-4 text-moss"
                        />
                      )}
                    </span>
                  </button>
                </div>
              )}

              {grouped.matched.length === 0 ? (
                <div className="px-3 py-5 text-center">
                  <p className="text-xs font-medium text-ink-soft">
                    Không có danh mục khớp &ldquo;{search.trim()}&rdquo;
                  </p>
                  {search.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        searchInputRef.current?.focus();
                      }}
                      className="t-press mt-2 inline-flex items-center rounded-lg border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-moss hover:bg-teal-50"
                    >
                      Xóa từ khóa
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {grouped.expense.length > 0 && (
                    <div role="group" aria-label="Chi tiêu">
                      <div className="flex items-center justify-between px-2 pt-1 pb-1 text-[11px] font-semibold text-ink-soft">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-rose-500"
                            aria-hidden="true"
                          />
                          Chi tiêu
                        </span>
                        <span className="font-medium tabular-nums text-ink-soft/80">
                          {grouped.expense.length}
                        </span>
                      </div>
                      <ul className="space-y-0.5">
                        {grouped.expense.map(renderCategoryItem)}
                      </ul>
                    </div>
                  )}

                  {grouped.income.length > 0 && (
                    <div
                      role="group"
                      aria-label="Thu nhập"
                      className={
                        grouped.expense.length > 0
                          ? "border-t border-line/65 pt-1.5"
                          : ""
                      }
                    >
                      <div className="flex items-center justify-between px-2 pt-0.5 pb-1 text-[11px] font-semibold text-ink-soft">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                            aria-hidden="true"
                          />
                          Thu nhập
                        </span>
                        <span className="font-medium tabular-nums text-ink-soft/80">
                          {grouped.income.length}
                        </span>
                      </div>
                      <ul className="space-y-0.5">
                        {grouped.income.map(renderCategoryItem)}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

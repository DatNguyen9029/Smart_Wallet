"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { formatVnd } from "@/lib/format/currency";
import {
  getCategoryColor,
  type CategoryBreakdownItem,
} from "@/components/reports/chart-palette";

interface CategoryDonutChartProps {
  items: CategoryBreakdownItem[];
  totalExpenseVnd: number;
  exactCount: number;
}

export function CategoryDonutChart({
  items,
  totalExpenseVnd,
  exactCount,
}: CategoryDonutChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeItem =
    activeIndex !== null && items[activeIndex] ? items[activeIndex] : null;
  const activeColor =
    activeIndex !== null && activeItem ? getCategoryColor(activeIndex) : null;

  const toggleIndex = (idx: number) => {
    setActiveIndex((prev) => (prev === idx ? null : idx));
  };

  return (
    <div className="space-y-4">
      <div
        className="relative mx-auto h-60 w-full min-w-0 rounded-xl border border-slate-100 bg-slate-50/50"
        onMouseLeave={() => setActiveIndex(null)}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="totalVnd"
              nameKey="categoryName"
              cx="50%"
              cy="50%"
              innerRadius={64}
              outerRadius={90}
              paddingAngle={4}
              cornerRadius={8}
              stroke="none"
              isAnimationActive
              animationDuration={550}
              animationEasing="ease-out"
              onClick={(_entry, idx) => toggleIndex(idx)}
              onMouseEnter={(_entry, idx) => setActiveIndex(idx)}
            >
              {items.map((item, idx) => {
                const dimmed = activeIndex !== null && activeIndex !== idx;
                return (
                  <Cell
                    key={item.categoryId}
                    fill={getCategoryColor(idx)}
                    fillOpacity={dimmed ? 0.35 : 1}
                    style={{
                      cursor: "pointer",
                      transition: "fill-opacity 180ms ease-out",
                      outline: "none",
                    }}
                  />
                );
              })}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {/* Interactive center readout with category icon */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-12 text-center">
          {activeItem && activeColor ? (
            <div
              key={activeItem.categoryId}
              className="t-page-enter flex flex-col items-center space-y-1"
            >
              <CategoryIconBadge
                icon={activeItem.categoryIcon}
                categoryName={activeItem.categoryName}
                categoryType="expense"
                size="xs"
              />
              <span className="inline-flex max-w-[116px] items-center justify-center gap-1 text-[11px] font-semibold text-slate-600">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: activeColor }}
                />
                <span className="truncate">{activeItem.categoryName}</span>
              </span>
              <p className="text-sm font-extrabold tabular-nums text-slate-900">
                {formatVnd(activeItem.totalVnd)}
              </p>
              <p className="text-[10px] font-medium text-slate-500">
                {activeItem.percent}% · {activeItem.count} giao dịch
              </p>
            </div>
          ) : (
            <div key="total" className="t-page-enter space-y-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Tổng chi
              </span>
              <p className="text-sm font-extrabold tabular-nums text-slate-900">
                {formatVnd(totalExpenseVnd)}
              </p>
              <p className="text-[10px] text-slate-500">
                {exactCount} giao dịch
              </p>
            </div>
          )}
        </div>

        {activeItem && (
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            className="t-press absolute right-2.5 top-2.5 rounded-full border border-slate-200 bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 shadow-xs backdrop-blur hover:bg-white"
          >
            Xem tổng
          </button>
        )}
      </div>

      <ul className="space-y-1.5">
        {items.map((item, idx) => {
          const color = getCategoryColor(idx);
          const isSelected = activeIndex === idx;
          return (
            <li key={item.categoryId}>
              <button
                type="button"
                onClick={() => toggleIndex(idx)}
                className={`t-press w-full space-y-1.5 rounded-xl px-2.5 py-2 text-left transition ${
                  isSelected
                    ? "bg-slate-100/90 ring-1 ring-slate-200"
                    : "hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800">
                    <CategoryIconBadge
                      icon={item.categoryIcon}
                      categoryName={item.categoryName}
                      categoryType="expense"
                      size="xs"
                    />
                    <span className="truncate font-semibold">
                      {item.categoryName}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      ({item.count})
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                    {formatVnd(item.totalVnd)}{" "}
                    <span className="text-[11px] font-medium text-slate-500">
                      · {item.percent}%
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out"
                    style={{
                      width: `${Math.min(100, item.percent)}%`,
                      backgroundColor: color,
                      opacity: activeIndex !== null && !isSelected ? 0.45 : 1,
                    }}
                  />
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatVnd } from "@/lib/format/currency";
import {
  getCategoryColor,
  type CategoryBreakdownItem,
} from "@/components/reports/chart-palette";

interface DonutTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: CategoryBreakdownItem;
    color?: string;
  }>;
}

function CategoryTooltip({ active, payload }: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <p className="font-semibold text-slate-900">{item.categoryName}</p>
      <p className="mt-0.5 font-bold tabular-nums text-slate-800">
        {formatVnd(item.totalVnd)}
      </p>
      <p className="text-[11px] text-slate-500">
        {item.percent}% · {item.count} giao dịch
      </p>
    </div>
  );
}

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
  return (
    <div className="space-y-4">
      <div className="evil-dot-grid relative mx-auto h-56 w-full min-w-0 rounded-xl border border-slate-100 bg-slate-50/40">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="totalVnd"
              nameKey="categoryName"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={84}
              paddingAngle={4}
              cornerRadius={8}
              stroke="none"
              isAnimationActive
              animationDuration={550}
              animationEasing="ease-out"
            >
              {items.map((item, idx) => (
                <Cell key={item.categoryId} fill={getCategoryColor(idx)} />
              ))}
            </Pie>
            <Tooltip content={<CategoryTooltip />} />
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Tổng chi
          </span>
          <span className="mt-0.5 max-w-[106px] truncate text-sm font-bold tabular-nums text-slate-900">
            {formatVnd(totalExpenseVnd)}
          </span>
          <span className="text-[10px] text-slate-500">
            {exactCount} giao dịch
          </span>
        </div>
      </div>

      <ul className="space-y-2.5">
        {items.map((item, idx) => {
          const color = getCategoryColor(idx);
          return (
            <li key={item.categoryId} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate">{item.categoryName}</span>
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
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

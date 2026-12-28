"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { formatVnd } from "@/lib/format/currency";
import { formatVnDateWithWeekday } from "@/lib/format/date";
import {
  CHART_GRID_COLOR,
  CHART_TICK_COLOR,
  EXPENSE_CHART_COLOR,
  INCOME_CHART_COLOR,
  formatShortVndAxis,
  type DailySeriesItem,
} from "@/components/reports/chart-palette";

interface CashflowTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: Array<{
    payload?: DailySeriesItem;
  }>;
}

function CashflowTooltip({ active, payload }: CashflowTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const net = item.incomeVnd - item.expenseVnd;
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-ink">
        {formatVnDateWithWeekday(item.date)}
      </p>
      <div className="mt-1 space-y-0.5 tabular-nums">
        <p className="flex items-center justify-between gap-4 text-emerald-700">
          <span>Thu</span>
          <span className="font-bold">{formatVnd(item.incomeVnd)}</span>
        </p>
        <p className="flex items-center justify-between gap-4 text-rose-700">
          <span>Chi</span>
          <span className="font-bold">{formatVnd(item.expenseVnd)}</span>
        </p>
        <p className="flex items-center justify-between gap-4 border-t border-line pt-1 text-ink">
          <span>Ròng</span>
          <span className="font-bold">{formatVnd(net)}</span>
        </p>
      </div>
    </div>
  );
}

export function DailyCashflowChart({ data }: { data: DailySeriesItem[] }) {
  const [chartMode, setChartMode] = useState<"area" | "bar">("area");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-[11px] font-medium text-ink-soft">
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: INCOME_CHART_COLOR }}
            />
            Thu
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: EXPENSE_CHART_COLOR }}
            />
            Chi
          </span>
        </div>

        <SlidingTabs
          size="sm"
          ariaLabel="Chuyển loại biểu đồ dòng tiền"
          value={chartMode}
          onChange={setChartMode}
          className="w-44"
          items={[
            { value: "area", label: "Miền" },
            { value: "bar", label: "Cột" },
          ]}
        />
      </div>

      <div className="h-56 w-full min-w-0 rounded-xl border border-line bg-paper/60 pt-2 pr-2">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === "area" ? (
            <AreaChart
              data={data}
              margin={{ top: 8, right: 6, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="evilIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={INCOME_CHART_COLOR}
                    stopOpacity={0.32}
                  />
                  <stop
                    offset="95%"
                    stopColor={INCOME_CHART_COLOR}
                    stopOpacity={0.02}
                  />
                </linearGradient>
                <linearGradient id="evilExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={EXPENSE_CHART_COLOR}
                    stopOpacity={0.3}
                  />
                  <stop
                    offset="95%"
                    stopColor={EXPENSE_CHART_COLOR}
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={CHART_GRID_COLOR}
              />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tick={{ fill: CHART_TICK_COLOR, fontSize: 10 }}
                interval="preserveStartEnd"
                minTickGap={16}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: CHART_TICK_COLOR, fontSize: 10 }}
                tickFormatter={formatShortVndAxis}
                width={48}
              />
              <Tooltip content={<CashflowTooltip />} />
              <Area
                type="monotone"
                dataKey="incomeVnd"
                name="Thu"
                stroke={INCOME_CHART_COLOR}
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#evilIncomeGrad)"
                activeDot={{ r: 4, strokeWidth: 0 }}
                animationDuration={550}
              />
              <Area
                type="monotone"
                dataKey="expenseVnd"
                name="Chi"
                stroke={EXPENSE_CHART_COLOR}
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#evilExpenseGrad)"
                activeDot={{ r: 4, strokeWidth: 0 }}
                animationDuration={550}
              />
            </AreaChart>
          ) : (
            <BarChart
              data={data}
              margin={{ top: 8, right: 6, left: -12, bottom: 0 }}
              barGap={2}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={CHART_GRID_COLOR}
              />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tick={{ fill: CHART_TICK_COLOR, fontSize: 10 }}
                interval="preserveStartEnd"
                minTickGap={16}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: CHART_TICK_COLOR, fontSize: 10 }}
                tickFormatter={formatShortVndAxis}
                width={48}
              />
              <Tooltip
                cursor={{ fill: "rgba(29, 27, 24, 0.05)" }}
                content={<CashflowTooltip />}
              />
              <Bar
                dataKey="incomeVnd"
                name="Thu"
                fill={INCOME_CHART_COLOR}
                radius={[5, 5, 0, 0]}
                maxBarSize={14}
                animationDuration={500}
              />
              <Bar
                dataKey="expenseVnd"
                name="Chi"
                fill={EXPENSE_CHART_COLOR}
                radius={[5, 5, 0, 0]}
                maxBarSize={14}
                animationDuration={500}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

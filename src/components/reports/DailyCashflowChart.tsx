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
import { formatVnd } from "@/lib/format/currency";
import { formatVnDateWithWeekday } from "@/lib/format/date";
import {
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
    <div className="rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <p className="font-semibold text-slate-900">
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
        <p className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1 text-slate-800">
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
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Thu
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Chi
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setChartMode("area")}
            className={`t-press rounded-md px-2.5 py-1 ${
              chartMode === "area"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Miền (Area)
          </button>
          <button
            type="button"
            onClick={() => setChartMode("bar")}
            className={`t-press rounded-md px-2.5 py-1 ${
              chartMode === "bar"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Cột (Bar)
          </button>
        </div>
      </div>

      <div className="evil-dot-grid h-56 w-full min-w-0 rounded-xl border border-slate-100 bg-slate-50/40 pt-2 pr-2">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === "area" ? (
            <AreaChart
              data={data}
              margin={{ top: 8, right: 6, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="evilIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="evilExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "#64748b", fontSize: 10 }}
                interval="preserveStartEnd"
                minTickGap={16}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: "#64748b", fontSize: 10 }}
                tickFormatter={formatShortVndAxis}
                width={48}
              />
              <Tooltip content={<CashflowTooltip />} />
              <Area
                type="monotone"
                dataKey="incomeVnd"
                name="Thu"
                stroke="#10b981"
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
                stroke="#f43f5e"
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
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "#64748b", fontSize: 10 }}
                interval="preserveStartEnd"
                minTickGap={16}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: "#64748b", fontSize: 10 }}
                tickFormatter={formatShortVndAxis}
                width={48}
              />
              <Tooltip
                cursor={{ fill: "rgba(15, 23, 42, 0.04)" }}
                content={<CashflowTooltip />}
              />
              <Bar
                dataKey="incomeVnd"
                name="Thu"
                fill="#10b981"
                radius={[5, 5, 0, 0]}
                maxBarSize={14}
                animationDuration={500}
              />
              <Bar
                dataKey="expenseVnd"
                name="Chi"
                fill="#f43f5e"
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

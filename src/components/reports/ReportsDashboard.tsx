"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Download,
  FileSpreadsheet,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { CsvExportSheet } from "@/components/reports/CsvExportSheet";
import { formatVnd } from "@/lib/format/currency";
import type {
  CategoryBreakdownItem,
  DailySeriesItem,
} from "@/components/reports/chart-palette";

const CategoryDonutChart = dynamic(
  () =>
    import("@/components/reports/CategoryDonutChart").then(
      (mod) => mod.CategoryDonutChart
    ),
  {
    ssr: false,
    loading: () => <div className="t-skeleton h-56 w-full rounded-xl" />,
  }
);

const DailyCashflowChart = dynamic(
  () =>
    import("@/components/reports/DailyCashflowChart").then(
      (mod) => mod.DailyCashflowChart
    ),
  {
    ssr: false,
    loading: () => <div className="t-skeleton h-56 w-full rounded-xl" />,
  }
);

interface MonthlyReportSummary {
  monthKey: string;
  totalIncomeVnd: number;
  totalExpenseVnd: number;
  netVnd: number;
  exactCount: number;
  unknownCount: number;
  unknownExpenseVnd: number;
  unknownIncomeVnd: number;
  expenseByCategory: CategoryBreakdownItem[];
  dailySeries: DailySeriesItem[];
}

function ReportsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="t-skeleton h-32 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        <div className="t-skeleton h-20 rounded-2xl" />
        <div className="t-skeleton h-20 rounded-2xl" />
      </div>
      <div className="t-skeleton h-72 w-full rounded-2xl" />
      <div className="t-skeleton h-64 w-full rounded-2xl" />
    </div>
  );
}

export function ReportsDashboard({ initialMonth }: { initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const [report, setReport] = useState<MonthlyReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reports/summary?month=${month}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.ok) {
          setErrorMsg(null);
          setReport(json.data.report as MonthlyReportSummary);
        } else {
          setErrorMsg(json?.error?.message ?? "Không tải được báo cáo.");
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Mất kết nối khi tải báo cáo.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const handleMonthChange = (nextMonth: string) => {
    setLoading(true);
    setMonth(nextMonth);
  };

  const expenseRatio =
    report && report.totalIncomeVnd > 0
      ? Math.min(
          100,
          Math.round((report.totalExpenseVnd / report.totalIncomeVnd) * 100)
        )
      : report && report.totalExpenseVnd > 0
        ? 100
        : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Báo cáo tháng</h1>
          <p className="text-xs text-slate-500">
            Chỉ cộng giao dịch có ngày chính xác.
          </p>
        </div>
        <label className="t-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
          <Calendar className="h-3.5 w-3.5 text-teal-700" />
          <input
            type="month"
            aria-label="Chọn tháng báo cáo"
            value={month}
            onChange={(e) => handleMonthChange(e.target.value)}
            className="bg-transparent text-xs font-semibold outline-none"
          />
        </label>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
        >
          {errorMsg}
        </p>
      )}

      {loading && !report ? (
        <ReportsSkeleton />
      ) : (
        report && (
          <div
            className={`space-y-4 transition-opacity duration-200 ${
              loading ? "opacity-60" : "opacity-100"
            }`}
          >
            {/* Hero Net Balance Card */}
            <section className="t-fade-up t-stagger-1 relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-teal-950 to-teal-800 p-5 text-white shadow-md shadow-slate-900/15">
              <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-teal-400/20 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-100">
                    <Wallet className="h-3.5 w-3.5" />
                    Chênh lệch ròng tháng {report.monthKey}
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums">
                    {report.netVnd >= 0 ? "+" : ""}
                    {formatVnd(report.netVnd)}
                  </p>
                </div>
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-teal-50 backdrop-blur-sm">
                  {report.exactCount} giao dịch
                </span>
              </div>

              <div className="relative mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-teal-100">
                  <span>Tỷ lệ chi / thu</span>
                  <span className="font-semibold tabular-nums">
                    {report.totalIncomeVnd > 0
                      ? `${expenseRatio}%`
                      : "Chưa có thu nhập"}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${
                      expenseRatio >= 100
                        ? "bg-rose-400"
                        : expenseRatio >= 80
                          ? "bg-amber-300"
                          : "bg-emerald-400"
                    }`}
                    style={{ width: `${expenseRatio}%` }}
                  />
                </div>
              </div>
            </section>

            {/* KPI Cards: Income & Expense */}
            <section className="t-fade-up t-stagger-2 grid grid-cols-2 gap-3">
              <div className="t-card-hover rounded-2xl border border-emerald-200/80 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-600">Tổng thu</p>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-base font-bold tabular-nums text-emerald-700">
                  {formatVnd(report.totalIncomeVnd)}
                </p>
              </div>
              <div className="t-card-hover rounded-2xl border border-rose-200/80 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-600">Tổng chi</p>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                    <TrendingDown className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-base font-bold tabular-nums text-rose-700">
                  {formatVnd(report.totalExpenseVnd)}
                </p>
              </div>
            </section>

            {/* INV-03: Unknown date isolated block */}
            {report.unknownCount > 0 && (
              <section className="t-fade-up flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <strong>
                    Giao dịch chưa xác định ngày ({report.unknownCount}):
                  </strong>{" "}
                  Chi {formatVnd(report.unknownExpenseVnd)} · Thu{" "}
                  {formatVnd(report.unknownIncomeVnd)} —{" "}
                  <em>không cộng vào tổng tháng ở trên</em>.
                </div>
              </section>
            )}

            {/* Chart 1: Rounded Donut by Category */}
            <section className="t-fade-up t-stagger-3 t-card-hover space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Chi tiêu theo danh mục
                </h2>
                <p className="text-[11px] text-slate-500">
                  Phân bổ tỷ trọng các khoản chi có ngày chính xác
                </p>
              </div>
              {report.expenseByCategory.length === 0 ? (
                <p className="rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-500">
                  Chưa có khoản chi nào có ngày chính xác trong tháng này.
                </p>
              ) : (
                <CategoryDonutChart
                  items={report.expenseByCategory}
                  totalExpenseVnd={report.totalExpenseVnd}
                  exactCount={report.exactCount}
                />
              )}
            </section>

            {/* Chart 2: Area / Bar Daily Cashflow */}
            <section className="t-fade-up t-stagger-4 t-card-hover space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Biến động thu/chi theo ngày
                </h2>
                <p className="text-[11px] text-slate-500">
                  Chuyển đổi giữa biểu đồ miền và biểu đồ cột
                </p>
              </div>
              <DailyCashflowChart data={report.dailySeries} />
            </section>

            {/* Accounting-grade CSV Export Card */}
            <section className="t-fade-up t-card-hover flex items-center justify-between gap-3 rounded-2xl border border-teal-200/90 bg-teal-50/70 p-4 shadow-xs">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-inset ring-teal-200">
                  <FileSpreadsheet className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    Xuất báo cáo CSV
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    Tổng hợp thu chi, phân bổ theo danh mục và chi tiết giao
                    dịch.
                  </p>
                </div>
              </div>
              <button
                id="btn-open-csv-export"
                type="button"
                onClick={() => setExportOpen(true)}
                className="t-press inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
              >
                <Download className="h-3.5 w-3.5" />
                Xuất CSV
              </button>
            </section>
          </div>
        )
      )}

      <CsvExportSheet
        key={month}
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultMonth={month}
      />
    </div>
  );
}

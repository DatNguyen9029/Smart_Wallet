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
import { formatMonthKeyLabel } from "@/lib/personalization/local-profile";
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
      <div className="t-skeleton h-36 w-full rounded-[1.6rem]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="t-skeleton h-24 rounded-2xl" />
        <div className="t-skeleton h-24 rounded-2xl" />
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
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-vermilion">
            Báo cáo
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-ink">
            Tờ báo cáo tháng
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft">
            Chỉ cộng giao dịch có ngày chính xác.
          </p>
        </div>
        <label className="t-press inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-ink-soft shadow-xs">
          <Calendar className="h-3.5 w-3.5 text-moss" />
          <input
            type="month"
            aria-label="Chọn tháng báo cáo"
            value={month}
            onChange={(e) => handleMonthChange(e.target.value)}
            className="bg-transparent text-xs font-semibold text-ink outline-none"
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
            {/* Hero Net Balance */}
            <section className="paper-dashboard t-fade-up t-stagger-1 relative overflow-hidden rounded-[1.6rem] p-5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-14 -right-12 h-40 w-40 rounded-full border border-paper/15"
              />
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-100">
                    <Wallet className="h-3.5 w-3.5" />
                    Chênh lệch {formatMonthKeyLabel(report.monthKey)}
                  </p>
                  <p className="font-display mt-2 text-[2.2rem] leading-none font-medium tracking-tight tabular-nums text-paper">
                    {report.netVnd >= 0 ? "+" : ""}
                    {formatVnd(report.netVnd)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-paper/25 px-2.5 py-1 text-[11px] font-semibold text-paper">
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
                <div className="h-2 w-full overflow-hidden rounded-full bg-paper/15">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${
                      expenseRatio >= 100
                        ? "bg-rose-300"
                        : expenseRatio >= 80
                          ? "bg-amber-300"
                          : "bg-emerald-300"
                    }`}
                    style={{ width: `${expenseRatio}%` }}
                  />
                </div>
              </div>
            </section>

            {/* KPI Cards: Income & Expense */}
            <section className="t-fade-up t-stagger-2 grid grid-cols-2 gap-3">
              <div className="paper-card t-card-hover p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-soft">Tổng thu</p>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2 text-xl font-semibold tabular-nums text-emerald-700">
                  {formatVnd(report.totalIncomeVnd)}
                </p>
              </div>
              <div className="paper-card t-card-hover p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-soft">Tổng chi</p>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                    <TrendingDown className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2 text-xl font-semibold tabular-nums text-rose-700">
                  {formatVnd(report.totalExpenseVnd)}
                </p>
              </div>
            </section>

            {/* INV-03: Unknown date isolated block */}
            {report.unknownCount > 0 && (
              <section className="t-fade-up flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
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

            {/* Chart 1: Donut by Category */}
            <section className="paper-card t-fade-up t-stagger-3 space-y-3 p-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Chi tiêu theo danh mục
                </h2>
                <p className="text-[11px] text-ink-soft">
                  Phân bổ tỷ trọng các khoản chi có ngày chính xác
                </p>
              </div>
              {report.expenseByCategory.length === 0 ? (
                <p className="rounded-xl bg-paper-deep/60 py-8 text-center text-xs text-ink-soft">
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
            <section className="paper-card t-fade-up t-stagger-4 space-y-3 p-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Biến động thu/chi theo ngày
                </h2>
                <p className="text-[11px] text-ink-soft">
                  Chuyển đổi giữa biểu đồ miền và biểu đồ cột
                </p>
              </div>
              <DailyCashflowChart data={report.dailySeries} />
            </section>

            {/* CSV Export — phiếu rời */}
            <section className="t-fade-up t-card-hover flex items-center justify-between gap-3 rounded-[1.35rem] border border-dashed border-moss/40 bg-card p-4 shadow-xs">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paper-deep text-moss ring-1 ring-inset ring-line">
                  <FileSpreadsheet className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-ink">
                    Xuất báo cáo CSV
                  </p>
                  <p className="truncate text-[11px] text-ink-soft">
                    Tổng hợp thu chi, phân bổ theo danh mục và chi tiết giao
                    dịch.
                  </p>
                </div>
              </div>
              <button
                id="btn-open-csv-export"
                type="button"
                onClick={() => setExportOpen(true)}
                className="t-press inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-moss px-3.5 py-2 text-xs font-semibold text-paper shadow-[3px_3px_0_rgba(29,27,24,0.16)] hover:bg-moss-deep"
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

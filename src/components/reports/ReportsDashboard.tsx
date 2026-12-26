"use client";

import { useEffect, useState } from "react";

interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  totalVnd: number;
  percent: number;
  count: number;
}

interface DailySeriesItem {
  date: string;
  day: number;
  incomeVnd: number;
  expenseVnd: number;
}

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

export function ReportsDashboard({ initialMonth }: { initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const [report, setReport] = useState<MonthlyReportSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const maxDaily = report
    ? Math.max(
        1,
        ...report.dailySeries.map((d) => Math.max(d.incomeVnd, d.expenseVnd))
      )
    : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Báo cáo tháng</h1>
          <p className="text-xs text-slate-500">
            Chỉ cộng giao dịch có ngày chính xác.
          </p>
        </div>
        <input
          type="month"
          aria-label="Chọn tháng báo cáo"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
        />
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMsg}
        </p>
      )}

      <a
        href={`/api/reports/export-csv?month=${month}`}
        download
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
      >
        Xuất file CSV tháng {month} (UTF-8 BOM)
      </a>

      {report && (
        <>
          <section className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-[11px] font-medium text-emerald-800">Tổng thu</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-emerald-900">
                {report.totalIncomeVnd.toLocaleString("vi-VN")} đ
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
              <p className="text-[11px] font-medium text-rose-800">Tổng chi</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-rose-900">
                {report.totalExpenseVnd.toLocaleString("vi-VN")} đ
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-medium text-slate-600">Chênh lệch</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                {report.netVnd.toLocaleString("vi-VN")} đ
              </p>
            </div>
          </section>

          {report.unknownCount > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <strong>Giao dịch chưa xác định ngày ({report.unknownCount}):</strong>{" "}
              Chi {report.unknownExpenseVnd.toLocaleString("vi-VN")} đ · Thu{" "}
              {report.unknownIncomeVnd.toLocaleString("vi-VN")} đ —{" "}
              <em>không cộng vào tổng tháng ở trên</em>.
            </section>
          )}

          {/* Biểu đồ 1: Chi tiêu theo danh mục */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900">
              Chi tiêu theo danh mục
            </h2>
            {report.expenseByCategory.length === 0 ? (
              <p className="text-xs text-slate-500">
                Chưa có khoản chi nào có ngày chính xác trong tháng này.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {report.expenseByCategory.map((item) => (
                  <li key={item.categoryId} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {item.categoryName} ({item.count})
                      </span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {item.totalVnd.toLocaleString("vi-VN")} đ ·{" "}
                        {item.percent}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-600"
                        style={{ width: `${Math.min(100, item.percent)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Biểu đồ 2: Thu / Chi theo ngày trong tháng */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Biến động thu/chi theo ngày
              </h2>
              <div className="flex gap-2 text-[10px] text-slate-600">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-sm bg-emerald-500" />
                  Thu
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-sm bg-rose-500" />
                  Chi
                </span>
              </div>
            </div>
            <div className="flex h-36 items-end gap-[2px] overflow-x-auto pb-1">
              {report.dailySeries.map((d) => {
                const incPct =
                  d.incomeVnd > 0
                    ? Math.max(4, Math.round((d.incomeVnd / maxDaily) * 100))
                    : 0;
                const expPct =
                  d.expenseVnd > 0
                    ? Math.max(4, Math.round((d.expenseVnd / maxDaily) * 100))
                    : 0;
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: Thu ${d.incomeVnd.toLocaleString("vi-VN")}đ | Chi ${d.expenseVnd.toLocaleString("vi-VN")}đ`}
                    className="flex h-full min-w-[10px] flex-1 flex-col items-center justify-end gap-1"
                  >
                    <div className="flex h-full w-full items-end justify-center gap-[1px]">
                      {incPct > 0 && (
                        <div
                          className="w-1.5 rounded-t bg-emerald-500"
                          style={{ height: `${incPct}%` }}
                        />
                      )}
                      {expPct > 0 && (
                        <div
                          className="w-1.5 rounded-t bg-rose-500"
                          style={{ height: `${expPct}%` }}
                        />
                      )}
                    </div>
                    <span className="text-[8px] text-slate-400">
                      {d.day === 1 || d.day % 5 === 0 ? d.day : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

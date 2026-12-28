"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Mic } from "lucide-react";
import { formatVnd } from "@/lib/format/currency";
import { formatMonthKeyLabel } from "@/lib/personalization/local-profile";

interface SummaryData {
  totalIncomeVnd: number;
  totalExpenseVnd: number;
  netVnd: number;
  unknownCount: number;
}

type LoadState =
  | { status: "loading" }
  | { status: "ready"; summary: SummaryData }
  | { status: "error" };

export function TodayLedgerCard({ monthKey }: { monthKey: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reports/summary?month=${encodeURIComponent(monthKey)}`)
      .then((res) => res.json())
      .then((json: unknown) => {
        if (cancelled) return;
        const payload = json as {
          ok?: boolean;
          data?: { report?: SummaryData };
        };
        if (payload?.ok && payload.data?.report) {
          setState({ status: "ready", summary: payload.data.report });
        } else {
          setState({ status: "error" });
        }
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  return (
    <section className="paper-dashboard t-fade-up t-stagger-1 relative overflow-hidden rounded-[1.6rem] p-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-14 -right-12 h-40 w-40 rounded-full border border-paper/15"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">
            Trang sổ · {formatMonthKeyLabel(monthKey)}
          </p>
          <p className="mt-2 text-xs text-teal-100/90">Tổng chi tháng này</p>
          <p
            aria-live="polite"
            className="font-display mt-1 text-[2.35rem] leading-none font-medium tracking-tight tabular-nums text-paper"
          >
            {state.status === "ready"
              ? formatVnd(state.summary.totalExpenseVnd)
              : state.status === "loading"
                ? "…"
                : "—"}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="font-display hidden h-12 w-12 shrink-0 items-center justify-center rounded-full border border-paper/25 text-lg italic text-paper/80 min-[360px]:flex"
        >
          V
        </span>
      </div>

      {state.status === "ready" && (
        <div className="relative mt-4 grid grid-cols-2 gap-3 border-t border-paper/15 pt-3 text-xs">
          <div>
            <p className="text-teal-100/80">Tổng thu</p>
            <p className="mt-0.5 font-semibold tabular-nums text-paper">
              {formatVnd(state.summary.totalIncomeVnd)}
            </p>
          </div>
          <div>
            <p className="text-teal-100/80">Chênh lệch</p>
            <p
              className={`mt-0.5 font-semibold tabular-nums ${
                state.summary.netVnd >= 0
                  ? "text-emerald-100"
                  : "text-rose-100"
              }`}
            >
              {state.summary.netVnd >= 0 ? "+" : ""}
              {formatVnd(state.summary.netVnd)}
            </p>
          </div>
        </div>
      )}

      {state.status === "error" && (
        <p className="relative mt-3 text-[11px] text-teal-100/85">
          Chưa xem được tổng tháng lúc này. Bạn vẫn có thể ghi khoản mới.
        </p>
      )}

      {state.status === "ready" && state.summary.unknownCount > 0 && (
        <p className="relative mt-2.5 text-[11px] leading-relaxed text-amber-100">
          Còn {state.summary.unknownCount} khoản chưa rõ ngày — không cộng vào
          tổng tháng này.
        </p>
      )}

      <div className="relative mt-5 grid grid-cols-2 gap-2">
        <Link
          href="/app/voice"
          className="t-press inline-flex items-center justify-center gap-2 rounded-xl bg-paper px-3 py-2.5 text-sm font-semibold text-moss shadow-[3px_3px_0_rgba(0,0,0,0.18)] hover:bg-amber-50"
        >
          <Mic className="h-4 w-4" />
          Ghi một khoản
        </Link>
        <Link
          href="/app/reports"
          className="t-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-paper/25 px-3 py-2.5 text-sm font-semibold text-paper hover:bg-paper/10"
        >
          Xem báo cáo
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

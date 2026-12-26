"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import {
  formatVnd,
  formatVndInput,
  parseVndInput,
} from "@/lib/format/currency";

interface ExpenseCategory {
  id: string;
  name: string;
}

interface BudgetProgressItem {
  id: string;
  categoryId: string;
  categoryName: string;
  monthKey: string;
  limitVnd: number;
  spentVnd: number;
  remainingVnd: number;
  percent: number;
  alertLevel: "ok" | "warning_80" | "exceeded_100";
}

interface BudgetsManagerProps {
  initialMonth: string;
  expenseCategories: ExpenseCategory[];
}

export function BudgetsManager({
  initialMonth,
  expenseCategories,
}: BudgetsManagerProps) {
  const [month, setMonth] = useState(initialMonth);
  const [items, setItems] = useState<BudgetProgressItem[]>([]);
  const [categoryId, setCategoryId] = useState(expenseCategories[0]?.id ?? "");
  const [limitInput, setLimitInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reloadBudgets = useCallback(async () => {
    const res = await fetch(`/api/budgets?month=${month}`);
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) {
      setItems((json.data.budgets ?? []) as BudgetProgressItem[]);
    }
  }, [month]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/budgets?month=${month}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.ok) {
          setItems((json.data.budgets ?? []) as BudgetProgressItem[]);
        } else {
          setErrorMsg(json?.error?.message ?? "Không tải được ngân sách.");
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Mất kết nối khi tải ngân sách.");
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const limit = parseVndInput(limitInput);
    if (limit === null) {
      setErrorMsg("Hạn mức phải là số nguyên dương (VND).");
      return;
    }
    if (!categoryId) {
      setErrorMsg("Vui lòng chọn danh mục chi tiêu.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: categoryId,
          month_key: month,
          limit_vnd: limit,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không thể lưu hạn mức.");
        return;
      }
      setLimitInput("");
      setInfoMsg("Đã cập nhật hạn mức ngân sách.");
      await reloadBudgets();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    const res = await fetch(`/api/budgets?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      await reloadBudgets();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Target className="h-5 w-5 text-amber-600" />
            Ngân sách tháng
          </h1>
          <p className="text-xs text-slate-500">
            Cảnh báo 80% / 100% — chỉ tính chi tiêu có ngày chính xác.
          </p>
        </div>
        <label className="t-press inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
          <Calendar className="h-3.5 w-3.5 text-teal-700" />
          <input
            type="month"
            aria-label="Chọn tháng ngân sách"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="bg-transparent text-xs font-semibold outline-none"
          />
        </label>
      </div>

      {errorMsg && (
        <p className="t-fade-up rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMsg}
        </p>
      )}
      {infoMsg && (
        <p className="t-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {infoMsg}
        </p>
      )}

      <form
        onSubmit={handleSaveBudget}
        className="t-fade-up t-stagger-1 space-y-2.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
      >
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <Plus className="h-4 w-4 text-teal-700" />
          Đặt / cập nhật hạn mức tháng {month}
        </p>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
        >
          {expenseCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="relative">
          <input
            type="text"
            inputMode="numeric"
            required
            placeholder="Hạn mức (vd: 2.000.000)"
            value={limitInput}
            onChange={(e) => setLimitInput(formatVndInput(e.target.value))}
            className="w-full rounded-xl border border-slate-300 py-2 pl-3 pr-14 text-sm tabular-nums outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
            VND
          </span>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="t-press w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
        >
          {saving ? "Đang lưu..." : "Lưu hạn mức"}
        </button>
      </form>

      {items.length === 0 ? (
        <p className="t-fade-up rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Chưa thiết lập ngân sách nào cho tháng {month}.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item, idx) => {
            const barColor =
              item.alertLevel === "exceeded_100"
                ? "bg-rose-500"
                : item.alertLevel === "warning_80"
                  ? "bg-amber-500"
                  : "bg-teal-600";
            const badge =
              item.alertLevel === "exceeded_100"
                ? {
                    text: "Vượt 100%",
                    cls: "bg-rose-100 text-rose-800",
                    Icon: AlertTriangle,
                  }
                : item.alertLevel === "warning_80"
                  ? {
                      text: "Cảnh báo ≥80%",
                      cls: "bg-amber-100 text-amber-800",
                      Icon: AlertTriangle,
                    }
                  : {
                      text: "An toàn",
                      cls: "bg-emerald-100 text-emerald-800",
                      Icon: CheckCircle2,
                    };
            const BadgeIcon = badge.Icon;
            const stagger =
              idx === 0
                ? "t-stagger-1"
                : idx === 1
                  ? "t-stagger-2"
                  : idx === 2
                    ? "t-stagger-3"
                    : "t-stagger-4";

            return (
              <li
                key={item.id}
                className={`t-fade-up ${stagger} t-card-hover space-y-2.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {item.categoryName}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                  >
                    <BadgeIcon className="h-3 w-3" />
                    {badge.text} · {item.percent}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
                    style={{ width: `${Math.min(100, item.percent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">
                    Đã chi:{" "}
                    <strong className="text-slate-900">
                      {formatVnd(item.spentVnd)}
                    </strong>{" "}
                    / {formatVnd(item.limitVnd)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="t-press inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

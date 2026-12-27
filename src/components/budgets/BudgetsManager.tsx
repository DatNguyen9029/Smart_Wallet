"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategorySelector } from "@/components/categories/CategorySelector";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { ToastBanner, type ToastState } from "@/components/ui/ToastBanner";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import {
  formatVnd,
  formatVndToThousands,
  parseVndThousandsInput,
} from "@/lib/format/currency";

interface ExpenseCategory {
  id: string;
  name: string;
  type: "expense" | "income";
  icon?: string | null;
}

interface BudgetProgressItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryIcon?: string | null;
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [categoryId, setCategoryId] = useState(expenseCategories[0]?.id ?? "");
  const [limitInput, setLimitInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (message: string, variant: ToastState["variant"] = "success") => {
      setToast({ message, variant, id: Date.now() });
    },
    []
  );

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
          setErrorMsg(null);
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

  const summary = useMemo(() => {
    const totalLimit = items.reduce((s, i) => s + i.limitVnd, 0);
    const totalSpent = items.reduce((s, i) => s + i.spentVnd, 0);
    const warningCount = items.filter(
      (i) => i.alertLevel === "warning_80"
    ).length;
    const exceededCount = items.filter(
      (i) => i.alertLevel === "exceeded_100"
    ).length;
    const overallPct =
      totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 1000) / 10 : 0;
    return {
      totalLimit,
      totalSpent,
      warningCount,
      exceededCount,
      overallPct,
    };
  }, [items]);

  const openCreateSheet = () => {
    setCategoryId(expenseCategories[0]?.id ?? "");
    setLimitInput("");
    setFormError(null);
    setSheetOpen(true);
  };

  const openEditBudget = (item: BudgetProgressItem) => {
    setCategoryId(item.categoryId);
    setLimitInput(formatVndToThousands(item.limitVnd));
    setFormError(null);
    setSheetOpen(true);
  };

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const limit = parseVndThousandsInput(limitInput);
    if (limit === null) {
      setFormError("Hạn mức phải là số nguyên dương (VND).");
      return;
    }
    if (!categoryId) {
      setFormError("Vui lòng chọn danh mục chi tiêu.");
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
        setFormError(json?.error?.message ?? "Không thể lưu hạn mức.");
        return;
      }
      setLimitInput("");
      setSheetOpen(false);
      await reloadBudgets();
      showToast("Đã cập nhật hạn mức ngân sách.");
    } catch {
      setFormError("Lỗi kết nối khi lưu hạn mức.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    const res = await fetch(`/api/budgets?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      await reloadBudgets();
      showToast("Đã xóa hạn mức ngân sách.");
    } else {
      showToast("Không xóa được hạn mức.", "error");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Target className="h-5 w-5 text-amber-600" />
            Ngân sách tháng
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Cảnh báo 80% / 100% — chỉ tính chi tiêu có ngày chính xác.
          </p>
        </div>
        <button
          id="btn-add-budget"
          type="button"
          onClick={openCreateSheet}
          className="t-press inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Đặt hạn mức
        </button>
      </div>

      <label className="t-press inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
        <Calendar className="h-3.5 w-3.5 text-teal-700" />
        <span>Kỳ ngân sách:</span>
        <input
          type="month"
          aria-label="Chọn tháng ngân sách"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="bg-transparent text-xs font-bold outline-none"
        />
      </label>

      {errorMsg && (
        <p className="t-fade-up rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </p>
      )}

      {/* Tổng quan ngân sách tháng */}
      {items.length > 0 && (
        <section className="t-fade-up t-stagger-1 space-y-3 rounded-2xl bg-gradient-to-br from-slate-900 via-teal-950 to-teal-800 p-4 text-white shadow-md shadow-slate-900/15">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-teal-100">
                Tổng chi so với hạn mức ({items.length} danh mục)
              </p>
              <p className="mt-1 text-xl font-extrabold tabular-nums">
                {formatVnd(summary.totalSpent)}{" "}
                <span className="text-xs font-medium text-teal-200">
                  / {formatVnd(summary.totalLimit)}
                </span>
              </p>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums text-teal-50">
              {summary.overallPct}%
            </span>
          </div>

          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                summary.overallPct >= 100
                  ? "bg-rose-400"
                  : summary.overallPct >= 80
                    ? "bg-amber-300"
                    : "bg-emerald-400"
              }`}
              style={{ width: `${Math.min(100, summary.overallPct)}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-white/60"
            />
          </div>

          {(summary.warningCount > 0 || summary.exceededCount > 0) && (
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              {summary.exceededCount > 0 && (
                <span className="rounded-full bg-rose-500/25 px-2.5 py-0.5 text-rose-100">
                  {summary.exceededCount} vượt 100%
                </span>
              )}
              {summary.warningCount > 0 && (
                <span className="rounded-full bg-amber-400/25 px-2.5 py-0.5 text-amber-100">
                  {summary.warningCount} cảnh báo ≥80%
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {items.length === 0 ? (
        <div className="t-fade-up rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="text-sm font-medium text-slate-700">
            Chưa thiết lập ngân sách nào cho tháng {month}.
          </p>
          <button
            type="button"
            onClick={openCreateSheet}
            className="t-press mt-3 inline-flex items-center gap-1 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Đặt hạn mức đầu tiên
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item, idx) => {
            const matchedCat = expenseCategories.find(
              (c) => c.id === item.categoryId
            );
            const iconKey = item.categoryIcon ?? matchedCat?.icon ?? null;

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
                      text: "≥80%",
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
                className={`t-fade-up ${stagger} t-card-hover space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CategoryIconBadge
                      icon={iconKey}
                      categoryName={item.categoryName}
                      categoryType="expense"
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {item.categoryName}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {item.remainingVnd >= 0
                          ? `Còn ${formatVnd(item.remainingVnd)}`
                          : `Vượt ${formatVnd(Math.abs(item.remainingVnd))}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${badge.cls}`}
                  >
                    <BadgeIcon className="h-3 w-3" />
                    {badge.text} · {item.percent}%
                  </span>
                </div>

                {/* Progress bar with 80% threshold marker */}
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
                    style={{ width: `${Math.min(100, item.percent)}%` }}
                  />
                  <span
                    aria-hidden="true"
                    title="Mốc cảnh báo 80%"
                    className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-slate-400/70"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="tabular-nums">
                    Đã chi:{" "}
                    <strong className="text-slate-900">
                      {formatVnd(item.spentVnd)}
                    </strong>{" "}
                    / {formatVnd(item.limitVnd)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditBudget(item)}
                      className="t-press inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Pencil className="h-3 w-3" />
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="t-press inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Xóa
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <DraggableBottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={`Đặt hạn mức tháng ${month}`}
        subtitle="Chọn danh mục chi tiêu và hạn mức theo đơn vị nghìn đồng."
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="t-press w-1/3 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Đóng
            </button>
            <button
              type="submit"
              form="budget-sheet-form"
              disabled={saving}
              className="t-press w-2/3 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? "Đang lưu..." : "Lưu hạn mức"}
            </button>
          </div>
        }
      >
        <form
          id="budget-sheet-form"
          onSubmit={handleSaveBudget}
          className="space-y-4"
        >
          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {formError}
            </p>
          )}

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-700">
              Danh mục chi tiêu
            </span>
            <CategorySelector
              categories={expenseCategories}
              value={categoryId}
              onChange={setCategoryId}
              ariaLabel="Chọn danh mục đặt ngân sách"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-700">
              Hạn mức (đơn vị: nghìn đồng)
            </span>
            <VndAmountInput
              required
              value={limitInput}
              onChange={setLimitInput}
              placeholder="vd: 2.000 = 2 triệu VND"
            />
          </div>
        </form>
      </DraggableBottomSheet>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategorySelector } from "@/components/categories/CategorySelector";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { PaperMonthPicker } from "@/components/ui/PaperMonthPicker";
import { ToastBanner, type ToastState } from "@/components/ui/ToastBanner";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import {
  formatVnd,
  formatVndNumber,
  parseVndInput,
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
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
    const controller = new AbortController();
    fetch(`/api/budgets?month=${month}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (json?.ok) {
          setErrorMsg(null);
          setItems((json.data.budgets ?? []) as BudgetProgressItem[]);
        } else {
          setErrorMsg(json?.error?.message ?? "Không tải được ngân sách.");
        }
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        setErrorMsg("Mất kết nối khi tải ngân sách.");
      });
    return () => {
      controller.abort();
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
    setLimitInput(formatVndNumber(item.limitVnd));
    setFormError(null);
    setSheetOpen(true);
  };

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const limit = parseVndInput(limitInput);
    if (limit === null) {
      setFormError("Hạn mức phải lớn hơn 0 (đ).");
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
    if (deletingId) return;
    setErrorMsg(null);
    setDeletingId(id);
    try {
      const res = await fetch(`/api/budgets?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        await reloadBudgets();
        showToast("Đã xóa hạn mức ngân sách.");
      } else {
        showToast("Không xóa được hạn mức.", "error");
      }
    } catch {
      showToast("Mất kết nối khi xóa hạn mức.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Ngân sách tháng
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft">
            Cảnh báo ở mốc 80% và 100%, chỉ tính chi tiêu có ngày chính xác.
          </p>
        </div>
        <button
          id="btn-add-budget"
          type="button"
          onClick={openCreateSheet}
          className="t-press inline-flex shrink-0 items-center gap-1 rounded-xl bg-moss px-3 py-2 text-xs font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
        >
          <Plus className="h-3.5 w-3.5" />
          Đặt hạn mức
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-ink-soft">
          Kỳ ngân sách:
        </span>
        <div className="w-[158px]">
          <PaperMonthPicker
            id="budgets-month-picker"
            ariaLabel="Chọn tháng ngân sách"
            value={month}
            currentMonthIso={initialMonth}
            onChange={setMonth}
          />
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </p>
      )}

      {/* Tổng quan ngân sách tháng */}
      {items.length > 0 && (
        <section className="paper-dashboard space-y-3 rounded-[1.35rem] p-4 text-paper">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-teal-100">
                Tổng chi so với hạn mức ({items.length} danh mục)
              </p>
              <p className="font-display mt-1 text-2xl font-semibold tabular-nums">
                {formatVnd(summary.totalSpent)}{" "}
                <span className="text-xs font-medium text-paper/70">
                  / {formatVnd(summary.totalLimit)}
                </span>
              </p>
            </div>
            <span className="rounded-full bg-paper/15 px-2.5 py-1 text-xs font-bold tabular-nums text-paper">
              {summary.overallPct}%
            </span>
          </div>

          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-card/15">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                summary.overallPct >= 100
                  ? "bg-rose-400"
                  : summary.overallPct >= 80
                    ? "bg-amber-300"
                    : "bg-emerald-300"
              }`}
              style={{ width: `${Math.min(100, summary.overallPct)}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-card/60"
            />
          </div>

          {(summary.warningCount > 0 || summary.exceededCount > 0) && (
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              {summary.exceededCount > 0 && (
                <span className="rounded-full bg-rose-950/40 px-2.5 py-0.5 text-rose-50">
                  {summary.exceededCount} vượt 100%
                </span>
              )}
              {summary.warningCount > 0 && (
                <span className="rounded-full bg-amber-950/35 px-2.5 py-0.5 text-amber-50">
                  {summary.warningCount} cảnh báo ≥80%
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-card/70 p-6 text-center">
          <p className="text-sm font-medium text-ink-soft">
            Chưa thiết lập ngân sách nào cho tháng {month}.
          </p>
          <button
            type="button"
            onClick={openCreateSheet}
            className="t-press mt-3 inline-flex items-center gap-1 rounded-xl bg-moss px-4 py-2 text-xs font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
          >
            <Plus className="h-3.5 w-3.5" />
            Đặt hạn mức đầu tiên
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const matchedCat = expenseCategories.find(
              (c) => c.id === item.categoryId
            );
            const iconKey = item.categoryIcon ?? matchedCat?.icon ?? null;

            const barColor =
              item.alertLevel === "exceeded_100"
                ? "bg-vermilion"
                : item.alertLevel === "warning_80"
                  ? "bg-ochre"
                  : "bg-moss";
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

            return (
              <li key={item.id} className="paper-card space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CategoryIconBadge
                      icon={iconKey}
                      categoryName={item.categoryName}
                      categoryType="expense"
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {item.categoryName}
                      </p>
                      <p className="text-[11px] text-ink-soft tabular-nums">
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
                    {badge.text} ({item.percent}%)
                  </span>
                </div>

                {/* Progress bar with 80% threshold marker */}
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
                    style={{ width: `${Math.min(100, item.percent)}%` }}
                  />
                  <span
                    aria-hidden="true"
                    title="Mốc cảnh báo 80%"
                    className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-ink-soft/60"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
                  <span className="tabular-nums">
                    Đã chi:{" "}
                    <strong className="text-ink">
                      {formatVnd(item.spentVnd)}
                    </strong>{" "}
                    / {formatVnd(item.limitVnd)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditBudget(item)}
                      className="t-press inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 font-medium text-ink-soft hover:bg-paper-deep"
                    >
                      <Pencil className="h-3 w-3" />
                      Sửa
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item.id)}
                      className="t-press inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                    >
                      <Trash2 className="h-3 w-3" />
                      {deletingId === item.id ? "Đang xóa..." : "Xóa"}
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
        subtitle="Chọn danh mục chi tiêu và hạn mức theo đồng (đ)."
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="t-press w-1/3 rounded-xl border border-line bg-card py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep"
            >
              Đóng
            </button>
            <button
              type="submit"
              form="budget-sheet-form"
              disabled={saving}
              className="t-press w-2/3 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-xs hover:bg-moss-deep disabled:opacity-60"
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
            <span className="block text-xs font-semibold text-ink-soft">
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
            <label
              htmlFor="budget-limit"
              className="block text-xs font-semibold text-ink-soft"
            >
              Hạn mức (đ)
            </label>
            <VndAmountInput
              id="budget-limit"
              required
              value={limitInput}
              onChange={setLimitInput}
            />
          </div>
        </form>
      </DraggableBottomSheet>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Download,
  Mic,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { CategoryFilterDropdown } from "@/components/categories/CategoryFilterDropdown";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategorySelector } from "@/components/categories/CategorySelector";
import { CsvExportSheet } from "@/components/reports/CsvExportSheet";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { PaperDatePicker } from "@/components/ui/PaperDatePicker";
import { PaperMonthPicker } from "@/components/ui/PaperMonthPicker";
import {
  PaperSelectDropdown,
  type PaperSelectOption,
} from "@/components/ui/PaperSelectDropdown";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { ToastBanner, type ToastState } from "@/components/ui/ToastBanner";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import { resolveCategoryForTypeFilter } from "@/lib/categories/filter-categories";
import {
  formatVnd,
  formatVndNumber,
  parseVndInput,
} from "@/lib/format/currency";
import { formatVnDateWithWeekday } from "@/lib/format/date";
import { formatMonthKeyLabel } from "@/lib/personalization/local-profile";

export interface CategoryOption {
  id: string;
  name: string;
  type: "expense" | "income";
  icon?: string | null;
}

export interface TransactionRow {
  id: string;
  request_id: string;
  transaction_type: "expense" | "income";
  amount_vnd: number;
  category_id: string;
  category_name: string;
  category_icon?: string | null;
  transaction_date: string | null;
  date_status: "exact" | "unknown";
  note: string;
  input_source: string;
  category_source: string;
}

interface TransactionsManagerProps {
  initialMonth: string;
  todayVn: string;
  categories: CategoryOption[];
}

const SOURCE_LABELS: Record<string, string> = {
  voice_ai: "Giọng nói AI",
  text_ai: "Câu chữ AI",
  manual: "Nhập tay",
};

const DATE_STATUS_OPTIONS: readonly PaperSelectOption<
  "all" | "exact" | "unknown"
>[] = [
  {
    value: "all",
    label: "Mọi trạng thái ngày",
    description: "Gồm cả giao dịch rõ ngày và chưa rõ",
    dotClass: "bg-slate-400",
  },
  {
    value: "exact",
    label: "Ngày chính xác",
    description: "Tính vào tổng thu chi trong tháng",
    dotClass: "bg-emerald-600",
  },
  {
    value: "unknown",
    label: "Chưa xác định ngày",
    description: "Hiển thị riêng, chưa cộng vào tổng tháng",
    dotClass: "bg-amber-500",
  },
];

interface DateGroup {
  date: string;
  rows: TransactionRow[];
  incomeTotal: number;
  expenseTotal: number;
}

export function TransactionsManager({
  initialMonth,
  todayVn,
  categories,
}: TransactionsManagerProps) {
  const [month, setMonth] = useState(initialMonth);
  const [typeFilter, setTypeFilter] = useState<"all" | "expense" | "income">(
    "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "exact" | "unknown">(
    "all"
  );
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  // Sheet thêm mới / chỉnh sửa
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<"expense" | "income">("expense");
  const [formAmount, setFormAmount] = useState("");
  const [formCategoryId, setFormCategoryId] = useState(
    categories.find((c) => c.type === "expense")?.id ?? ""
  );
  const [formDateStatus, setFormDateStatus] = useState<"exact" | "unknown">(
    "exact"
  );
  const [formDate, setFormDate] = useState(todayVn);
  const [formNote, setFormNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showToast = useCallback(
    (message: string, variant: ToastState["variant"] = "success") => {
      setToast({ message, variant, id: Date.now() });
    },
    []
  );

  const handleTypeFilterChange = useCallback(
    (nextType: "all" | "expense" | "income") => {
      setTypeFilter(nextType);
      setCategoryFilter((prev) =>
        resolveCategoryForTypeFilter(categories, prev, nextType)
      );
    },
    [categories]
  );

  const loadTransactions = useCallback(async () => {
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (categoryFilter !== "all") params.set("category_id", categoryFilter);
    if (statusFilter !== "all") params.set("date_status", statusFilter);
    if (query.trim()) params.set("q", query.trim());

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/transactions?${params.toString()}`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error?.message ?? "Không tải được giao dịch.");
        setRows([]);
        return;
      }
      setRows(json.data.transactions ?? []);
    } catch {
      setErrorMsg("Mất kết nối khi tải danh sách giao dịch.");
    } finally {
      setLoading(false);
    }
  }, [month, typeFilter, categoryFilter, statusFilter, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (categoryFilter !== "all") params.set("category_id", categoryFilter);
    if (statusFilter !== "all") params.set("date_status", statusFilter);
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());

    fetch(`/api/transactions?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.ok) {
          setErrorMsg(json?.error?.message ?? "Không tải được giao dịch.");
          setRows([]);
        } else {
          setErrorMsg(null);
          setRows(json.data.transactions ?? []);
        }
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        setErrorMsg("Mất kết nối khi tải danh sách giao dịch.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [month, typeFilter, categoryFilter, statusFilter, debouncedQuery]);

  function openCreateForm() {
    setEditingId(null);
    setFormType("expense");
    setFormAmount("");
    setFormCategoryId(categories.find((c) => c.type === "expense")?.id ?? "");
    setFormDateStatus("exact");
    setFormDate(todayVn);
    setFormNote("");
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(tx: TransactionRow) {
    setEditingId(tx.id);
    setFormType(tx.transaction_type);
    setFormAmount(formatVndNumber(tx.amount_vnd));
    setFormCategoryId(tx.category_id);
    setFormDateStatus(tx.date_status);
    setFormDate(tx.transaction_date ?? todayVn);
    setFormNote(tx.note);
    setFormError(null);
    setShowForm(true);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const amount = parseVndInput(formAmount);
    if (amount === null) {
      setFormError("Vui lòng nhập số tiền lớn hơn 0 (đ).");
      return;
    }
    if (!formCategoryId) {
      setFormError("Vui lòng chọn danh mục.");
      return;
    }
    if (formDateStatus === "exact" && !formDate) {
      setFormError("Vui lòng chọn ngày hoặc bật 'Chưa xác định ngày'.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        transaction_type: formType,
        amount_vnd: amount,
        category_id: formCategoryId,
        transaction_date: formDateStatus === "exact" ? formDate : null,
        date_status: formDateStatus,
        note: formNote.trim(),
      };
      const url = editingId
        ? `/api/transactions/${editingId}`
        : "/api/transactions";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setFormError(json?.error?.message ?? "Không lưu được giao dịch.");
        return;
      }

      setShowForm(false);
      setEditingId(null);
      await loadTransactions();
      showToast(
        editingId ? "Đã cập nhật giao dịch." : "Đã thêm giao dịch thủ công."
      );
    } catch {
      setFormError("Lỗi kết nối khi lưu giao dịch.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (deletingId) return;
    setErrorMsg(null);
    setDeletingId(id);
    try {
      const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        showToast(json?.error?.message ?? "Không xóa được giao dịch.", "error");
        return;
      }
      setConfirmDeleteId(null);
      await loadTransactions();
      showToast("Đã xóa giao dịch.");
    } catch {
      showToast("Lỗi kết nối khi xóa giao dịch.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  const exactRows = useMemo(
    () => rows.filter((r) => r.date_status === "exact"),
    [rows]
  );
  const unknownRows = useMemo(
    () => rows.filter((r) => r.date_status === "unknown"),
    [rows]
  );
  const groupedExactRows = useMemo<DateGroup[]>(() => {
    const map = new Map<string, DateGroup>();
    for (const tx of exactRows) {
      const dateKey = tx.transaction_date ?? "";
      const group = map.get(dateKey) ?? {
        date: dateKey,
        rows: [],
        incomeTotal: 0,
        expenseTotal: 0,
      };
      group.rows.push(tx);
      if (tx.transaction_type === "income") group.incomeTotal += tx.amount_vnd;
      else group.expenseTotal += tx.amount_vnd;
      map.set(dateKey, group);
    }
    return Array.from(map.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }, [exactRows]);

  const formCategories = categories.filter((c) => c.type === formType);
  const exactIncomeTotal = exactRows
    .filter((r) => r.transaction_type === "income")
    .reduce((sum, r) => sum + r.amount_vnd, 0);
  const exactExpenseTotal = exactRows
    .filter((r) => r.transaction_type === "expense")
    .reduce((sum, r) => sum + r.amount_vnd, 0);

  const renderRow = (tx: TransactionRow) => {
    const isIncome = tx.transaction_type === "income";
    const matchedCat = categories.find((c) => c.id === tx.category_id);
    const iconKey = tx.category_icon ?? matchedCat?.icon ?? null;

    return (
      <li key={tx.id} className="paper-card p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <CategoryIconBadge
              icon={iconKey}
              categoryName={tx.category_name}
              categoryType={tx.transaction_type}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {tx.note || tx.category_name}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft">
                <span className="font-medium text-ink-soft">
                  {tx.category_name}
                </span>
                {", "}
                {SOURCE_LABELS[tx.input_source] ?? tx.input_source}
                {tx.date_status === "unknown" && ", chưa rõ ngày"}
              </p>
            </div>
          </div>
          <p
            className={`font-display shrink-0 text-base font-semibold tabular-nums ${
              isIncome ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {isIncome ? "+" : "-"}
            {formatVnd(tx.amount_vnd)}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-line/80 pt-2">
          <button
            type="button"
            onClick={() => openEditForm(tx)}
            className="t-press inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-paper-deep"
          >
            <Pencil className="h-3 w-3" />
            Sửa
          </button>
          {confirmDeleteId === tx.id ? (
            <>
              <button
                type="button"
                disabled={deletingId === tx.id}
                onClick={() => void handleDelete(tx.id)}
                className="t-press rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-paper hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingId === tx.id ? "Đang xóa..." : "Xác nhận xóa"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="t-press rounded-lg px-2 py-1 text-xs text-ink-soft hover:text-ink"
              >
                Hủy
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(tx.id)}
              className="t-press inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3 w-3" />
              Xóa
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Giao dịch
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft">
            Nhóm theo ngày, lọc nhanh và xuất CSV khi cần.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            id="btn-tx-export-csv"
            type="button"
            onClick={() => setExportOpen(true)}
            aria-label="Xuất file CSV"
            className="t-press inline-flex items-center gap-1 rounded-xl border border-line bg-card px-2.5 py-2 text-xs font-semibold text-ink-soft shadow-xs hover:border-moss/30 hover:bg-teal-50 hover:text-moss"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            id="btn-add-transaction"
            type="button"
            onClick={openCreateForm}
            className="t-press inline-flex items-center gap-1 rounded-xl bg-moss px-3 py-2 text-xs font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm tay
          </button>
        </div>
      </div>

      {/* Bộ lọc gọn */}
      <section className="paper-card space-y-2.5 p-3.5">
        <SlidingTabs
          size="sm"
          ariaLabel="Lọc nhanh loại giao dịch"
          value={typeFilter}
          onChange={handleTypeFilterChange}
          items={[
            { value: "all", label: "Tất cả" },
            { value: "expense", label: "Chi tiêu" },
            { value: "income", label: "Thu nhập" },
          ]}
        />

        <div className="grid grid-cols-2 gap-2">
          <PaperMonthPicker
            id="tx-month-filter"
            ariaLabel="Chọn tháng"
            value={month}
            currentMonthIso={initialMonth}
            highlightWhenNotCurrent
            onChange={setMonth}
          />
          <PaperSelectDropdown
            id="tx-date-status-filter"
            ariaLabel="Lọc trạng thái ngày"
            value={statusFilter}
            defaultValue="all"
            onChange={setStatusFilter}
            options={DATE_STATUS_OPTIONS}
          />
        </div>

        <CategoryFilterDropdown
          id="tx-category-filter"
          ariaLabel="Lọc danh mục"
          categories={categories}
          value={categoryFilter}
          typeFilter={typeFilter}
          onChange={setCategoryFilter}
        />

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            id="tx-search-input"
            type="search"
            placeholder="Tìm theo ghi chú hoặc danh mục..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="field-paper py-2 pr-9 pl-9 text-sm"
          />
          {query && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-soft hover:bg-paper-deep hover:text-ink-soft"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="t-skeleton h-14 rounded-xl" />
            <div className="t-skeleton h-14 rounded-xl" />
            <div className="t-skeleton h-14 rounded-xl" />
          </div>
          <div className="t-skeleton h-20 rounded-2xl" />
          <div className="t-skeleton h-20 rounded-2xl" />
          <div className="t-skeleton h-20 rounded-2xl" />
        </div>
      ) : (
        <>
          <section className="paper-card grid grid-cols-3 divide-x divide-line/80">
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-soft">Thu</p>
              <p className="font-display mt-0.5 text-sm font-semibold tabular-nums text-emerald-700">
                +{formatVnd(exactIncomeTotal)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-soft">Chi</p>
              <p className="font-display mt-0.5 text-sm font-semibold tabular-nums text-rose-700">
                -{formatVnd(exactExpenseTotal)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-soft">Dư</p>
              <p className="font-display mt-0.5 text-sm font-semibold tabular-nums text-ink">
                {formatVnd(exactIncomeTotal - exactExpenseTotal)}
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display px-1 text-lg font-semibold text-ink">
              {month ? `Trong ${formatMonthKeyLabel(month)}` : "Trong tháng"}
              <span className="ml-1.5 text-sm font-normal text-ink-soft">
                ({exactRows.length} giao dịch)
              </span>
            </h2>
            {groupedExactRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card/70 p-6 text-center">
                <p className="text-sm font-medium text-ink-soft">
                  Chưa có giao dịch có ngày chính xác trong tháng này.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <Link
                    href="/app/voice"
                    className="t-press inline-flex items-center gap-1.5 rounded-xl bg-moss px-3.5 py-2 text-xs font-semibold text-paper hover:bg-moss-deep"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Ghi chép ngay
                  </Link>
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="t-press inline-flex items-center gap-1 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink-soft hover:bg-paper-deep/50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm tay
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {groupedExactRows.map((group) => (
                  <div key={group.date} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-semibold">
                      <span className="text-ink-soft">
                        {formatVnDateWithWeekday(group.date)}
                      </span>
                      <span className="flex items-center gap-2 tabular-nums">
                        {group.incomeTotal > 0 && (
                          <span className="text-emerald-700">
                            +{formatVnd(group.incomeTotal)}
                          </span>
                        )}
                        {group.expenseTotal > 0 && (
                          <span className="text-rose-700">
                            -{formatVnd(group.expenseTotal)}
                          </span>
                        )}
                      </span>
                    </div>
                    <ul className="space-y-2">{group.rows.map(renderRow)}</ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {unknownRows.length > 0 && (
            <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                Chưa xác định ngày ({unknownRows.length}), không cộng vào tổng
                tháng
              </h2>
              <ul className="space-y-2">{unknownRows.map(renderRow)}</ul>
            </section>
          )}
        </>
      )}

      {/* Draggable Bottom Sheet for Create / Edit */}
      <DraggableBottomSheet
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setEditingId(null);
        }}
        title={editingId ? "Sửa giao dịch" : "Thêm giao dịch thủ công"}
        subtitle="Chọn loại, số tiền (đ) và danh mục trực quan."
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="t-press w-1/3 rounded-xl border border-line bg-card py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep"
            >
              Đóng
            </button>
            <button
              type="submit"
              form="tx-sheet-form"
              disabled={saving}
              className="t-press w-2/3 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-xs hover:bg-moss-deep disabled:opacity-60"
            >
              {saving ? "Đang lưu..." : editingId ? "Cập nhật" : "Lưu giao dịch"}
            </button>
          </div>
        }
      >
        <form
          id="tx-sheet-form"
          onSubmit={handleSaveForm}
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

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFormType("expense");
                const first = categories.find((c) => c.type === "expense");
                if (first) setFormCategoryId(first.id);
              }}
              className={`t-press rounded-xl border py-2 text-xs font-semibold ${
                formType === "expense"
                  ? "border-rose-600 bg-rose-50 text-rose-700"
                  : "border-line bg-card text-ink-soft"
              }`}
            >
              Chi tiêu
            </button>
            <button
              type="button"
              onClick={() => {
                setFormType("income");
                const first = categories.find((c) => c.type === "income");
                if (first) setFormCategoryId(first.id);
              }}
              className={`t-press rounded-xl border py-2 text-xs font-semibold ${
                formType === "income"
                  ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                  : "border-line bg-card text-ink-soft"
              }`}
            >
              Thu nhập
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tx-amount"
              className="block text-xs font-semibold text-ink-soft"
            >
              Số tiền (đ)
            </label>
            <VndAmountInput
              id="tx-amount"
              required
              value={formAmount}
              onChange={setFormAmount}
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-soft">
              Danh mục
            </span>
            <CategorySelector
              categories={formCategories}
              value={formCategoryId}
              onChange={setFormCategoryId}
              ariaLabel="Chọn danh mục giao dịch"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-soft">
                Ngày giao dịch
              </span>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                <input
                  type="checkbox"
                  checked={formDateStatus === "unknown"}
                  onChange={(e) =>
                    setFormDateStatus(e.target.checked ? "unknown" : "exact")
                  }
                />
                Chưa xác định ngày
              </label>
            </div>
            {formDateStatus === "exact" && (
              <PaperDatePicker
                id="tx-form-date"
                ariaLabel="Chọn ngày giao dịch"
                value={formDate}
                todayIso={todayVn}
                max={todayVn}
                onChange={setFormDate}
                zIndex={75}
              />
            )}
          </div>

          <input
            type="text"
            maxLength={300}
            placeholder="Ghi chú ngắn gọn"
            value={formNote}
            onChange={(e) => setFormNote(e.target.value)}
            className="field-paper px-3 py-2 text-sm"
          />
        </form>
      </DraggableBottomSheet>

      <CsvExportSheet
        key={`${month}-${typeFilter}-${statusFilter}-${categoryFilter}`}
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultMonth={month}
        defaultType={typeFilter}
        defaultDateStatus={statusFilter}
        defaultCategoryId={categoryFilter}
        categories={categories}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

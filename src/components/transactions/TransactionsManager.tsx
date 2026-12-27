"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Download,
  ListOrdered,
  Mic,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { CategorySelector } from "@/components/categories/CategorySelector";
import { CsvExportSheet } from "@/components/reports/CsvExportSheet";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { ToastBanner, type ToastState } from "@/components/ui/ToastBanner";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import {
  formatVnd,
  formatVndNumber,
  parseVndInput,
} from "@/lib/format/currency";
import { formatVnDateWithWeekday } from "@/lib/format/date";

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
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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
    let cancelled = false;
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (categoryFilter !== "all") params.set("category_id", categoryFilter);
    if (statusFilter !== "all") params.set("date_status", statusFilter);
    if (query.trim()) params.set("q", query.trim());

    fetch(`/api/transactions?${params.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (!json?.ok) {
          setErrorMsg(json?.error?.message ?? "Không tải được giao dịch.");
          setRows([]);
        } else {
          setErrorMsg(null);
          setRows(json.data.transactions ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Mất kết nối khi tải danh sách giao dịch.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [month, typeFilter, categoryFilter, statusFilter, query]);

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
      setFormError("Số tiền phải là số nguyên dương (đồng).");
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
    setErrorMsg(null);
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
      <li
        key={tx.id}
        className="t-card-hover rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <CategoryIconBadge
              icon={iconKey}
              categoryName={tx.category_name}
              categoryType={tx.transaction_type}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">
                {tx.note || tx.category_name}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                <span className="font-medium text-slate-700">
                  {tx.category_name}
                </span>{" "}
                · {SOURCE_LABELS[tx.input_source] ?? tx.input_source}
                {tx.date_status === "unknown" && " · Chưa rõ ngày"}
              </p>
            </div>
          </div>
          <p
            className={`shrink-0 text-sm font-bold tabular-nums ${
              isIncome ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {isIncome ? "+" : "-"}
            {formatVnd(tx.amount_vnd)}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => openEditForm(tx)}
            className="t-press inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Pencil className="h-3 w-3" />
            Sửa
          </button>
          {confirmDeleteId === tx.id ? (
            <>
              <button
                type="button"
                onClick={() => void handleDelete(tx.id)}
                className="t-press rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Xác nhận xóa
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="t-press rounded-lg px-2 py-1 text-xs text-slate-500 hover:text-slate-800"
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
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <ListOrdered className="h-5 w-5 text-teal-700" />
            Giao dịch
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Nhóm theo ngày, lọc nhanh &amp; xuất báo cáo CSV.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            id="btn-tx-export-csv"
            type="button"
            onClick={() => setExportOpen(true)}
            aria-label="Xuất file CSV"
            className="t-press inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            id="btn-add-transaction"
            type="button"
            onClick={openCreateForm}
            className="t-press inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm tay
          </button>
        </div>
      </div>

      {/* Bộ lọc gọn */}
      <section className="t-fade-up t-stagger-1 space-y-2.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
        <SlidingTabs
          size="sm"
          ariaLabel="Lọc nhanh loại giao dịch"
          value={typeFilter}
          onChange={setTypeFilter}
          items={[
            { value: "all", label: "Tất cả" },
            { value: "expense", label: "Chi tiêu" },
            { value: "income", label: "Thu nhập" },
          ]}
        />

        <div className="grid grid-cols-2 gap-2">
          <input
            type="month"
            aria-label="Chọn tháng"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-600"
          />
          <select
            aria-label="Lọc trạng thái ngày"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value === "exact"
                  ? "exact"
                  : e.target.value === "unknown"
                    ? "unknown"
                    : "all"
              )
            }
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-600"
          >
            <option value="all">Mọi trạng thái ngày</option>
            <option value="exact">Ngày chính xác</option>
            <option value="unknown">Chưa xác định ngày</option>
          </select>
        </div>

        <select
          aria-label="Lọc danh mục"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-600"
        >
          <option value="all">Mọi danh mục</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.type === "income" ? "Thu" : "Chi"})
            </option>
          ))}
        </select>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="tx-search-input"
            type="search"
            placeholder="Tìm theo ghi chú hoặc danh mục..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-9 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
          {query && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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
          <section className="t-fade-up t-stagger-2 grid grid-cols-3 gap-2">
            <div className="t-card-hover rounded-xl border border-emerald-200/80 bg-emerald-50 p-2.5 text-center">
              <p className="text-[10px] font-medium text-emerald-800">Thu</p>
              <p className="text-xs font-bold tabular-nums text-emerald-900">
                +{formatVnd(exactIncomeTotal)}
              </p>
            </div>
            <div className="t-card-hover rounded-xl border border-rose-200/80 bg-rose-50 p-2.5 text-center">
              <p className="text-[10px] font-medium text-rose-800">Chi</p>
              <p className="text-xs font-bold tabular-nums text-rose-900">
                -{formatVnd(exactExpenseTotal)}
              </p>
            </div>
            <div className="t-card-hover rounded-xl border border-slate-200/90 bg-white p-2.5 text-center">
              <p className="text-[10px] font-medium text-slate-600">Dư</p>
              <p className="text-xs font-bold tabular-nums text-slate-900">
                {formatVnd(exactIncomeTotal - exactExpenseTotal)}
              </p>
            </div>
          </section>

          <section className="t-fade-up t-stagger-3 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Trong tháng {month} ({exactRows.length})
            </h2>
            {groupedExactRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Chưa có giao dịch có ngày chính xác trong tháng này.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <Link
                    href="/app/voice"
                    className="t-press inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Nói AI ngay
                  </Link>
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="t-press inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                      <span className="text-slate-600">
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
            <section className="t-fade-up space-y-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                Chưa xác định ngày ({unknownRows.length}) — Không cộng vào tổng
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
              className="t-press w-1/3 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Đóng
            </button>
            <button
              type="submit"
              form="tx-sheet-form"
              disabled={saving}
              className="t-press w-2/3 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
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
                  : "border-slate-300 bg-white text-slate-600"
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
                  : "border-slate-300 bg-white text-slate-600"
              }`}
            >
              Thu nhập
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tx-amount"
              className="block text-xs font-semibold text-slate-700"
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
            <span className="block text-xs font-semibold text-slate-700">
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
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={formDateStatus === "unknown"}
                onChange={(e) =>
                  setFormDateStatus(e.target.checked ? "unknown" : "exact")
                }
              />
              Chưa xác định ngày
            </label>
            {formDateStatus === "exact" && (
              <div className="space-y-1">
                <input
                  type="date"
                  value={formDate}
                  max={todayVn}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                {formDate && (
                  <p className="text-[11px] font-medium text-teal-700">
                    {formatVnDateWithWeekday(formDate)}
                  </p>
                )}
              </div>
            )}
          </div>

          <input
            type="text"
            maxLength={300}
            placeholder="Ghi chú ngắn gọn"
            value={formNote}
            onChange={(e) => setFormNote(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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

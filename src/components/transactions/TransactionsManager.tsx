"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ListOrdered,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { VndAmountInput } from "@/components/ui/VndAmountInput";
import {
  formatVnd,
  formatVndToThousands,
  parseVndThousandsInput,
} from "@/lib/format/currency";
import { formatVnDateWithWeekday } from "@/lib/format/date";

export interface CategoryOption {
  id: string;
  name: string;
  type: "expense" | "income";
}

export interface TransactionRow {
  id: string;
  request_id: string;
  transaction_type: "expense" | "income";
  amount_vnd: number;
  category_id: string;
  category_name: string;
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

export function TransactionsManager({
  initialMonth,
  todayVn,
  categories,
}: TransactionsManagerProps) {
  const [month, setMonth] = useState(initialMonth);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form thêm mới / chỉnh sửa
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
    setErrorMsg(null);
    setShowForm(true);
  }

  function openEditForm(tx: TransactionRow) {
    setEditingId(tx.id);
    setFormType(tx.transaction_type);
    setFormAmount(formatVndToThousands(tx.amount_vnd));
    setFormCategoryId(tx.category_id);
    setFormDateStatus(tx.date_status);
    setFormDate(tx.transaction_date ?? todayVn);
    setFormNote(tx.note);
    setErrorMsg(null);
    setShowForm(true);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const amount = parseVndThousandsInput(formAmount);
    if (amount === null) {
      setErrorMsg("Số tiền phải là số nguyên dương (VND).");
      return;
    }
    if (!formCategoryId) {
      setErrorMsg("Vui lòng chọn danh mục.");
      return;
    }
    if (formDateStatus === "exact" && !formDate) {
      setErrorMsg("Vui lòng chọn ngày hoặc bật 'Chưa xác định ngày'.");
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
        setErrorMsg(json?.error?.message ?? "Không lưu được giao dịch.");
        return;
      }

      setShowForm(false);
      setEditingId(null);
      await loadTransactions();
    } catch {
      setErrorMsg("Lỗi kết nối khi lưu giao dịch.");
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
        setErrorMsg(json?.error?.message ?? "Không xóa được giao dịch.");
        return;
      }
      setConfirmDeleteId(null);
      await loadTransactions();
    } catch {
      setErrorMsg("Lỗi kết nối khi xóa giao dịch.");
    }
  }

  const exactRows = rows.filter((r) => r.date_status === "exact");
  const unknownRows = rows.filter((r) => r.date_status === "unknown");
  const formCategories = categories.filter((c) => c.type === formType);
  const exactIncomeTotal = exactRows
    .filter((r) => r.transaction_type === "income")
    .reduce((sum, r) => sum + r.amount_vnd, 0);
  const exactExpenseTotal = exactRows
    .filter((r) => r.transaction_type === "expense")
    .reduce((sum, r) => sum + r.amount_vnd, 0);

  const renderRow = (tx: TransactionRow) => {
    const isIncome = tx.transaction_type === "income";
    return (
      <li
        key={tx.id}
        className="t-card-hover rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                isIncome
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              {isIncome ? (
                <ArrowDownLeft className="h-4 w-4" />
              ) : (
                <ArrowUpRight className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">
                {tx.note || tx.category_name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {tx.category_name} ·{" "}
                {tx.date_status === "exact"
                  ? formatVnDateWithWeekday(tx.transaction_date, { short: true })
                  : "Chưa rõ ngày"}{" "}
                · {SOURCE_LABELS[tx.input_source] ?? tx.input_source}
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
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <ListOrdered className="h-5 w-5 text-teal-700" />
            Giao dịch
          </h1>
          <p className="text-xs text-slate-500">
            Quản lý, lọc và tìm kiếm giao dịch đã xác nhận.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="t-press inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm tay
        </button>
      </div>

      {/* Bộ lọc gọn */}
      <section className="t-fade-up t-stagger-1 space-y-2.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
        <div className="grid grid-cols-2 gap-2">
          <input
            type="month"
            aria-label="Chọn tháng"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
          />
          <select
            aria-label="Lọc loại giao dịch"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="all">Tất cả loại</option>
            <option value="expense">Chi tiêu</option>
            <option value="income">Thu nhập</option>
          </select>
          <select
            aria-label="Lọc danh mục"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="all">Mọi danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc trạng thái ngày"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          >
            <option value="all">Mọi trạng thái ngày</option>
            <option value="exact">Ngày chính xác</option>
            <option value="unknown">Chưa xác định ngày</option>
          </select>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Tìm theo ghi chú hoặc danh mục..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {/* Biểu mẫu thêm tay / sửa */}
      {showForm && (
        <form
          onSubmit={handleSaveForm}
          className="t-fade-up space-y-3 rounded-2xl border border-teal-200 bg-teal-50/50 p-4 shadow-xs"
        >
          <h2 className="text-sm font-bold text-slate-900">
            {editingId ? "Sửa giao dịch" : "Thêm giao dịch thủ công"}
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFormType("expense");
                const first = categories.find((c) => c.type === "expense");
                if (first) setFormCategoryId(first.id);
              }}
              className={`rounded-lg border py-1.5 text-xs font-semibold ${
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
              className={`rounded-lg border py-1.5 text-xs font-semibold ${
                formType === "income"
                  ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                  : "border-slate-300 bg-white text-slate-600"
              }`}
            >
              Thu nhập
            </button>
          </div>
          <VndAmountInput
            required
            value={formAmount}
            onChange={setFormAmount}
            placeholder="Ví dụ: 45 hoặc 2 + 3 (= 5.000 VND)"
          />
          <select
            value={formCategoryId}
            onChange={(e) => setFormCategoryId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {formCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="space-y-1">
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
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="w-1/3 rounded-lg border border-slate-300 bg-white py-2 text-xs font-semibold text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-2/3 rounded-lg bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? "Đang lưu..." : editingId ? "Cập nhật" : "Lưu giao dịch"}
            </button>
          </div>
        </form>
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

          <section className="t-fade-up t-stagger-3 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Trong tháng {month} ({exactRows.length})
            </h2>
            {exactRows.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                Chưa có giao dịch có ngày chính xác trong tháng này.
              </p>
            ) : (
              <ul className="space-y-2">{exactRows.map(renderRow)}</ul>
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
    </div>
  );
}

"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { AnimatedSuccessCheck } from "@/components/ui/AnimatedSuccessCheck";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { SlidingTabs } from "@/components/ui/SlidingTabs";

interface CsvCategoryOption {
  id: string;
  name: string;
}

interface CsvExportSheetProps {
  open: boolean;
  onClose: () => void;
  defaultMonth: string;
  defaultType?: "all" | "expense" | "income";
  defaultDateStatus?: "all" | "exact" | "unknown";
  defaultCategoryId?: string;
  categories?: CsvCategoryOption[];
}

export function CsvExportSheet({
  open,
  onClose,
  defaultMonth,
  defaultType = "all",
  defaultDateStatus = "all",
  defaultCategoryId = "all",
  categories = [],
}: CsvExportSheetProps) {
  const [scope, setScope] = useState<"month" | "range" | "all">("month");
  const [month, setMonth] = useState(defaultMonth);
  const [fromDate, setFromDate] = useState(`${defaultMonth}-01`);
  const [toDate, setToDate] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "expense" | "income">(
    defaultType
  );
  const [dateStatus, setDateStatus] = useState<"all" | "exact" | "unknown">(
    defaultDateStatus
  );
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [format, setFormat] = useState<"report" | "raw">("report");
  const [delimiter, setDelimiter] = useState<"comma" | "semicolon">("comma");
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Đồng bộ giá trị mặc định khi mở lại sheet
  const handleClose = () => {
    setErrorMsg(null);
    setDownloaded(false);
    onClose();
  };

  const prefix =
    format === "raw" ? "vi-thong-minh-du-lieu" : "vi-thong-minh-bao-cao";
  const previewFilename =
    scope === "month"
      ? `${prefix}-${month || defaultMonth}.csv`
      : scope === "range"
        ? `${prefix}-${fromDate || "all"}-den-${toDate || "nay"}.csv`
        : `${prefix}-tat-ca.csv`;

  const handleDownload = async () => {
    setErrorMsg(null);
    setDownloaded(false);

    if (scope === "month" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      setErrorMsg("Vui lòng chọn tháng hợp lệ.");
      return;
    }
    if (scope === "range" && fromDate && toDate && fromDate > toDate) {
      setErrorMsg("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
      return;
    }

    const params = new URLSearchParams();
    params.set("scope", scope);
    if (scope === "month") params.set("month", month);
    if (scope === "range") {
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
    }
    params.set("type", typeFilter);
    params.set("date_status", dateStatus);
    if (categoryId && categoryId !== "all") {
      params.set("category_id", categoryId);
    }
    params.set("format", format);
    params.set("delimiter", delimiter);

    setDownloading(true);
    try {
      const res = await fetch(`/api/reports/export-csv?${params.toString()}`);
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setErrorMsg(
          json?.error?.message ?? "Không thể xuất file CSV. Vui lòng thử lại."
        );
        return;
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = previewFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      setDownloaded(true);
    } catch {
      setErrorMsg("Mất kết nối mạng khi tải file CSV.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <DraggableBottomSheet
      open={open}
      onClose={handleClose}
      title="Xuất báo cáo CSV chỉnh chu"
      subtitle="Mở chuẩn tiếng Việt trên Microsoft Excel & Google Sheets (UTF-8 BOM)."
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="t-press w-1/3 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Đóng
          </button>
          <button
            id="btn-confirm-export-csv"
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="t-press inline-flex w-2/3 items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
          >
            {downloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang tạo file...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Tải file CSV
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Format switcher */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700">
            Cấu trúc file
          </span>
          <SlidingTabs
            size="sm"
            ariaLabel="Chọn cấu trúc file CSV"
            value={format}
            onChange={setFormat}
            items={[
              { value: "report", label: "Báo cáo chỉnh chu" },
              { value: "raw", label: "Bảng phẳng (Raw)" },
            ]}
          />
          <p className="text-[11px] text-slate-500">
            {format === "report"
              ? "Gồm thông tin kỳ, tổng hợp thu/chi, phân bổ chi theo danh mục, bảng chi tiết 12 cột và dòng tổng cộng tĩnh."
              : "Chỉ gồm dòng tiêu đề và dữ liệu 12 cột phẳng — phù hợp nhập lại vào Excel PivotTable hoặc Pandas."}
          </p>
        </div>

        {/* Scope */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-700">
            Phạm vi thời gian
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ["month", "Theo tháng"],
                ["range", "Khoảng ngày"],
                ["all", "Tất cả"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScope(key)}
                className={`t-press rounded-xl border py-2 text-xs font-semibold ${
                  scope === key
                    ? "border-teal-600 bg-teal-50 text-teal-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {scope === "month" && (
            <input
              type="month"
              aria-label="Tháng xuất CSV"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          )}

          {scope === "range" && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] font-medium text-slate-600">
                <span>Từ ngày</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-teal-600"
                />
              </label>
              <label className="space-y-1 text-[11px] font-medium text-slate-600">
                <span>Đến ngày</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-teal-600"
                />
              </label>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Loại giao dịch</span>
            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(
                  e.target.value === "expense"
                    ? "expense"
                    : e.target.value === "income"
                      ? "income"
                      : "all"
                )
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-600"
            >
              <option value="all">Cả thu &amp; chi</option>
              <option value="expense">Chỉ chi tiêu</option>
              <option value="income">Chỉ thu nhập</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Trạng thái ngày</span>
            <select
              value={dateStatus}
              onChange={(e) =>
                setDateStatus(
                  e.target.value === "exact"
                    ? "exact"
                    : e.target.value === "unknown"
                      ? "unknown"
                      : "all"
                )
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-600"
            >
              <option value="all">Tất cả</option>
              <option value="exact">Ngày chính xác</option>
              <option value="unknown">Chưa xác định ngày</option>
            </select>
          </label>
        </div>

        {categories.length > 0 && (
          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Danh mục (tùy chọn)</span>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-600"
            >
              <option value="all">Mọi danh mục</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Delimiter */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700">
            Dấu phân cách cột
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDelimiter("comma")}
              className={`t-press rounded-xl border px-3 py-2 text-xs font-semibold ${
                delimiter === "comma"
                  ? "border-teal-600 bg-teal-50 text-teal-800"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              Dấu phẩy ( , ) · Chuẩn
            </button>
            <button
              type="button"
              onClick={() => setDelimiter("semicolon")}
              className={`t-press rounded-xl border px-3 py-2 text-xs font-semibold ${
                delimiter === "semicolon"
                  ? "border-teal-600 bg-teal-50 text-teal-800"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              Chấm phẩy ( ; ) · Excel VN
            </button>
          </div>
        </div>

        {/* Preview Card */}
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-teal-700" />
            <span className="truncate">{previewFilename}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 ring-1 ring-inset ring-slate-200">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              UTF-8 BOM
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 ring-1 ring-inset ring-slate-200">
              <ShieldCheck className="h-3 w-3 text-teal-600" />
              Chống Formula Injection
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 ring-1 ring-inset ring-slate-200">
              12 cột chi tiết
            </span>
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {errorMsg}
          </p>
        )}

        {downloaded && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
            <AnimatedSuccessCheck active size={28} />
            <span>Đã tải xong {previewFilename}. Mở bằng Excel để xem chi tiết!</span>
          </div>
        )}
      </div>
    </DraggableBottomSheet>
  );
}

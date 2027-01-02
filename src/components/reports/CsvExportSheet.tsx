"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  CategoryFilterDropdown,
  type CategoryFilterOption,
} from "@/components/categories/CategoryFilterDropdown";
import { AnimatedSuccessCheck } from "@/components/ui/AnimatedSuccessCheck";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { PaperDatePicker } from "@/components/ui/PaperDatePicker";
import { PaperMonthPicker } from "@/components/ui/PaperMonthPicker";
import {
  PaperSelectDropdown,
  type PaperSelectOption,
} from "@/components/ui/PaperSelectDropdown";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { resolveCategoryForTypeFilter } from "@/lib/categories/filter-categories";

const CSV_TYPE_OPTIONS: readonly PaperSelectOption<
  "all" | "expense" | "income"
>[] = [
  { value: "all", label: "Cả thu & chi", dotClass: "bg-slate-400" },
  { value: "expense", label: "Chỉ chi tiêu", dotClass: "bg-rose-600" },
  { value: "income", label: "Chỉ thu nhập", dotClass: "bg-emerald-600" },
];

const CSV_DATE_STATUS_OPTIONS: readonly PaperSelectOption<
  "all" | "exact" | "unknown"
>[] = [
  { value: "all", label: "Tất cả", dotClass: "bg-slate-400" },
  { value: "exact", label: "Ngày chính xác", dotClass: "bg-emerald-600" },
  { value: "unknown", label: "Chưa xác định ngày", dotClass: "bg-amber-500" },
];

interface CsvCategoryOption {
  id: string;
  name: string;
  type?: "expense" | "income";
  icon?: string | null;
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

  const normalizedCategories = useMemo<CategoryFilterOption[]>(
    () =>
      categories.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type ?? "expense",
        icon: c.icon ?? null,
      })),
    [categories]
  );

  const handleTypeChange = (nextType: "all" | "expense" | "income") => {
    setTypeFilter(nextType);
    setCategoryId((prev) =>
      resolveCategoryForTypeFilter(normalizedCategories, prev, nextType)
    );
  };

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
      title="Xuất báo cáo CSV"
      subtitle="Mở được trên Excel và Google Sheets, hiển thị tiếng Việt đúng dấu."
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="t-press w-1/3 rounded-xl border border-line bg-card py-2.5 text-sm font-semibold text-ink-soft hover:bg-paper-deep"
          >
            Đóng
          </button>
          <button
            id="btn-confirm-export-csv"
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="t-press inline-flex w-2/3 items-center justify-center gap-2 rounded-xl bg-moss py-2.5 text-sm font-semibold text-paper shadow-[2px_2px_0_rgba(29,27,24,0.14)] hover:bg-moss-deep disabled:opacity-60"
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
          <span className="block text-xs font-semibold text-ink-soft">
            Cấu trúc file
          </span>
          <SlidingTabs
            size="sm"
            ariaLabel="Chọn cấu trúc file CSV"
            value={format}
            onChange={setFormat}
            items={[
              { value: "report", label: "Báo cáo tổng hợp" },
              { value: "raw", label: "Danh sách giao dịch" },
            ]}
          />
          <p className="text-[11px] text-ink-soft">
            {format === "report"
              ? "Gồm thông tin kỳ, tổng hợp thu chi, phân bổ chi theo danh mục, bảng chi tiết và dòng tổng cộng."
              : "Chỉ gồm danh sách giao dịch theo từng dòng, phù hợp để lọc, sắp xếp hoặc dùng cho bảng tổng hợp."}
          </p>
        </div>

        {/* Scope */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-ink-soft">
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
                    ? "border-moss bg-teal-50 text-moss"
                    : "border-line bg-card text-ink-soft hover:bg-paper-deep/60"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {scope === "month" && (
            <PaperMonthPicker
              id="csv-month-picker"
              ariaLabel="Tháng xuất CSV"
              value={month}
              currentMonthIso={defaultMonth}
              onChange={setMonth}
              size="md"
              zIndex={75}
            />
          )}

          {scope === "range" && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-ink-soft">
                  Từ ngày
                </span>
                <PaperDatePicker
                  id="csv-from-date"
                  ariaLabel="Từ ngày"
                  placeholder="Từ đầu kỳ"
                  value={fromDate}
                  max={toDate || undefined}
                  allowClear
                  shortLabel
                  size="sm"
                  onChange={setFromDate}
                  zIndex={75}
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-ink-soft">
                  Đến ngày
                </span>
                <PaperDatePicker
                  id="csv-to-date"
                  ariaLabel="Đến ngày"
                  placeholder="Đến hôm nay"
                  value={toDate}
                  min={fromDate || undefined}
                  allowClear
                  shortLabel
                  size="sm"
                  onChange={setToDate}
                  zIndex={75}
                />
              </div>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <span className="block text-xs font-semibold text-ink-soft">
              Loại giao dịch
            </span>
            <PaperSelectDropdown
              id="csv-type-filter"
              ariaLabel="Loại giao dịch xuất CSV"
              value={typeFilter}
              defaultValue="all"
              onChange={handleTypeChange}
              options={CSV_TYPE_OPTIONS}
              minPopoverWidth={200}
              zIndex={75}
            />
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-semibold text-ink-soft">
              Trạng thái ngày
            </span>
            <PaperSelectDropdown
              id="csv-date-status-filter"
              ariaLabel="Trạng thái ngày xuất CSV"
              value={dateStatus}
              defaultValue="all"
              onChange={setDateStatus}
              options={CSV_DATE_STATUS_OPTIONS}
              minPopoverWidth={210}
              zIndex={75}
            />
          </div>
        </div>

        {normalizedCategories.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-soft">
              Danh mục (tùy chọn)
            </span>
            <CategoryFilterDropdown
              id="csv-category-filter"
              ariaLabel="Chọn danh mục xuất CSV"
              categories={normalizedCategories}
              value={categoryId}
              typeFilter={typeFilter}
              onChange={setCategoryId}
              zIndex={75}
            />
          </div>
        )}

        {/* Delimiter */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-soft">
            Dấu phân cách cột
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDelimiter("comma")}
              className={`t-press rounded-xl border px-3 py-2 text-xs font-semibold ${
                delimiter === "comma"
                  ? "border-moss bg-teal-50 text-moss"
                  : "border-line bg-card text-ink-soft hover:bg-paper-deep/60"
              }`}
            >
              Dấu phẩy ( , )
            </button>
            <button
              type="button"
              onClick={() => setDelimiter("semicolon")}
              className={`t-press rounded-xl border px-3 py-2 text-xs font-semibold ${
                delimiter === "semicolon"
                  ? "border-moss bg-teal-50 text-moss"
                  : "border-line bg-card text-ink-soft hover:bg-paper-deep/60"
              }`}
            >
              Chấm phẩy ( ; ), Excel Việt Nam
            </button>
          </div>
        </div>

        {/* Preview Card */}
        <div className="paper-inset space-y-2 rounded-2xl p-3.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <FileSpreadsheet className="h-4 w-4 text-moss" />
            <span className="truncate">{previewFilename}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-ink-soft">
            <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 ring-1 ring-inset ring-line">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              Tiếng Việt có dấu
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 ring-1 ring-inset ring-line">
              <ShieldCheck className="h-3 w-3 text-moss" />
              An toàn khi mở bằng Excel
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 ring-1 ring-inset ring-line">
              Đầy đủ chi tiết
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
          <div className="flex items-center gap-2.5 rounded-xl border border-moss/25 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-moss-deep">
            <AnimatedSuccessCheck active size={28} />
            <span>Đã tải xong {previewFilename}. Mở bằng Excel để xem chi tiết!</span>
          </div>
        )}
      </div>
    </DraggableBottomSheet>
  );
}

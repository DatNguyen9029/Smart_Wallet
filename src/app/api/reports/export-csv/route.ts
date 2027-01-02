import { z } from "zod";
import { createErrorResponse } from "@/lib/api/errors";
import {
  buildTransactionsCsv,
  type CsvDelimiter,
  type CsvExportFormat,
} from "@/lib/rules/csv-exporter";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuidSchema = z.string().uuid();

const scopeSchema = z.enum(["month", "range", "all"]);
const typeSchema = z.enum(["all", "expense", "income"]);
const dateStatusSchema = z.enum(["all", "exact", "unknown"]);
const formatSchema = z.enum(["report", "raw"]);
const delimiterSchema = z.enum(["comma", "semicolon"]);

function formatExportedAtVn(now = new Date()): string {
  const formatted = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return `${formatted} (GMT+7)`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  return `Tháng ${m}/${y}`;
}

export async function GET(request: Request) {
  const auth = await getServerUserOnlyContext();
  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }
  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập để xuất file CSV.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const rawScope = url.searchParams.get("scope");
  const rawMonth = url.searchParams.get("month");
  const rawFrom = url.searchParams.get("from");
  const rawTo = url.searchParams.get("to");
  const rawType = url.searchParams.get("type") ?? "all";
  const rawCategoryId = url.searchParams.get("category_id");
  const rawDateStatus = url.searchParams.get("date_status") ?? "all";
  const rawFormat = url.searchParams.get("format") ?? "report";
  const rawDelimiter = url.searchParams.get("delimiter") ?? "comma";

  // Suy luận scope tương thích ngược với `?month=YYYY-MM`
  let scope: z.infer<typeof scopeSchema>;
  if (rawScope) {
    const parsedScope = scopeSchema.safeParse(rawScope);
    if (!parsedScope.success) {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Phạm vi xuất báo cáo không hợp lệ.",
        retryable: false,
      });
    }
    scope = parsedScope.data;
  } else if (rawFrom || rawTo) {
    scope = "range";
  } else if (rawMonth) {
    scope = "month";
  } else {
    scope = "all";
  }

  const parsedType = typeSchema.safeParse(rawType);
  const parsedDateStatus = dateStatusSchema.safeParse(rawDateStatus);
  const parsedFormat = formatSchema.safeParse(rawFormat);
  const parsedDelimiter = delimiterSchema.safeParse(rawDelimiter);

  if (
    !parsedType.success ||
    !parsedDateStatus.success ||
    !parsedFormat.success ||
    !parsedDelimiter.success
  ) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Bộ lọc hoặc định dạng xuất CSV không hợp lệ.",
      retryable: false,
    });
  }

  let filterMonth: string | null = null;
  let filterFrom: string | null = null;
  let filterTo: string | null = null;
  let filterCategoryId: string | null = null;

  if (scope === "month") {
    if (!rawMonth || !monthSchema.safeParse(rawMonth).success) {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Vui lòng chọn tháng hợp lệ.",
        retryable: false,
      });
    }
    filterMonth = rawMonth;
  }

  if (scope === "range") {
    if (
      (rawFrom && !isoDateSchema.safeParse(rawFrom).success) ||
      (rawTo && !isoDateSchema.safeParse(rawTo).success)
    ) {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Khoảng ngày không hợp lệ.",
        retryable: false,
      });
    }
    filterFrom = rawFrom;
    filterTo = rawTo;
    if (filterFrom && filterTo && filterFrom > filterTo) {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Ngày bắt đầu không được lớn hơn ngày kết thúc.",
        retryable: false,
      });
    }
  }

  if (rawCategoryId && rawCategoryId !== "all") {
    if (!uuidSchema.safeParse(rawCategoryId).success) {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Mã danh mục lọc không hợp lệ.",
        retryable: false,
      });
    }
    filterCategoryId = rawCategoryId;
  }

  const supabase = auth.supabase;
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  // Qua RLS: chỉ xuất giao dịch thuộc user hiện tại (D-14, INV-05)
  let query = supabase
    .from("transactions")
    .select(
      "transaction_date, date_status, transaction_type, amount_vnd, category_id, input_source, category_source, note, categories(name)"
    )
    .order("transaction_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (parsedType.data !== "all") {
    query = query.eq("transaction_type", parsedType.data);
  }
  if (filterCategoryId) {
    query = query.eq("category_id", filterCategoryId);
  }
  if (parsedDateStatus.data !== "all") {
    query = query.eq("date_status", parsedDateStatus.data);
  }
  if (scope === "month" && filterMonth) {
    const [y, m] = filterMonth.split("-").map((n) => Number.parseInt(n, 10));
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const start = `${filterMonth}-01`;
    const end = `${filterMonth}-${String(lastDay).padStart(2, "0")}`;
    if (parsedDateStatus.data === "exact") {
      query = query.gte("transaction_date", start).lte("transaction_date", end);
    } else if (parsedDateStatus.data !== "unknown") {
      query = query.or(
        `date_status.eq.unknown,and(transaction_date.gte.${start},transaction_date.lte.${end})`
      );
    }
  } else if (scope === "range" && (filterFrom || filterTo)) {
    const rangeParts: string[] = [];
    if (filterFrom) rangeParts.push(`transaction_date.gte.${filterFrom}`);
    if (filterTo) rangeParts.push(`transaction_date.lte.${filterTo}`);
    if (parsedDateStatus.data === "exact") {
      if (filterFrom) query = query.gte("transaction_date", filterFrom);
      if (filterTo) query = query.lte("transaction_date", filterTo);
    } else if (parsedDateStatus.data !== "unknown") {
      query = query.or(`date_status.eq.unknown,and(${rangeParts.join(",")})`);
    }
  }

  const { data, error } = await query;

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xuất dữ liệu giao dịch.",
      retryable: true,
    });
  }

  const filteredRows = (data ?? [])
    .filter((row) => {
      if (scope === "all") return true;
      if (row.date_status === "unknown") {
        // Chỉ kèm giao dịch chưa rõ ngày khi không ép exact
        return parsedDateStatus.data !== "exact";
      }
      if (typeof row.transaction_date !== "string") return false;
      if (scope === "month" && filterMonth) {
        return row.transaction_date.startsWith(`${filterMonth}-`);
      }
      if (scope === "range") {
        if (filterFrom && row.transaction_date < filterFrom) return false;
        if (filterTo && row.transaction_date > filterTo) return false;
        return true;
      }
      return true;
    })
    .map((row) => {
      const cat = Array.isArray(row.categories)
        ? row.categories[0]
        : row.categories;
      const source =
        row.input_source === "voice_ai"
          ? ("voice_ai" as const)
          : row.input_source === "text_ai"
            ? ("text_ai" as const)
            : ("manual" as const);
      return {
        transactionDate: row.transaction_date
          ? String(row.transaction_date)
          : null,
        dateStatus:
          row.date_status === "unknown"
            ? ("unknown" as const)
            : ("exact" as const),
        transactionType:
          row.transaction_type === "income"
            ? ("income" as const)
            : ("expense" as const),
        amountVnd: Number(row.amount_vnd),
        categoryName: cat?.name ? String(cat.name) : "Không rõ",
        inputSource: source,
        categorySource: row.category_source ? String(row.category_source) : null,
        note: String(row.note ?? ""),
      };
    });

  const periodLabel =
    scope === "month" && filterMonth
      ? formatMonthLabel(filterMonth)
      : scope === "range"
        ? `Từ ${filterFrom ?? "đầu"} đến ${filterTo ?? "hiện tại"}`
        : "Tất cả thời gian";

  const filterParts: string[] = [];
  filterParts.push(
    parsedType.data === "expense"
      ? "Chỉ chi tiêu"
      : parsedType.data === "income"
        ? "Chỉ thu nhập"
        : "Cả thu & chi"
  );
  if (parsedDateStatus.data === "exact") {
    filterParts.push("Chỉ ngày chính xác");
  } else if (parsedDateStatus.data === "unknown") {
    filterParts.push("Chỉ chưa xác định ngày");
  }
  if (filterCategoryId) {
    const matchedCatName = filteredRows[0]?.categoryName;
    filterParts.push(
      matchedCatName ? `Danh mục: ${matchedCatName}` : "1 danh mục đã chọn"
    );
  }

  const exportFormat: CsvExportFormat = parsedFormat.data;
  const delimiter: CsvDelimiter =
    parsedDelimiter.data === "semicolon" ? ";" : ",";

  const csvContent = buildTransactionsCsv(filteredRows, {
    format: exportFormat,
    delimiter,
    periodLabel,
    filterLabel: filterParts.join(" · "),
    exportedAtLabel: formatExportedAtVn(),
    dateFormat: exportFormat === "raw" ? "iso" : "vn",
  });

  const prefix =
    exportFormat === "raw" ? "vi-thong-minh-du-lieu" : "vi-thong-minh-bao-cao";
  const filename =
    scope === "month" && filterMonth
      ? `${prefix}-${filterMonth}.csv`
      : scope === "range"
        ? `${prefix}-${filterFrom ?? "all"}-den-${filterTo ?? "nay"}.csv`
        : `${prefix}-tat-ca.csv`;

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

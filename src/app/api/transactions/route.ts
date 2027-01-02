import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { resolveCategoryIconKey } from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import { isFutureVnDate } from "@/lib/rules/date-normalizer";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const uuidSchema = z.string().uuid();

const createManualTxSchema = z
  .object({
    request_id: z.string().uuid().optional(),
    transaction_type: z.enum(["expense", "income"]),
    amount_vnd: z.number().int().positive().max(1_000_000_000_000),
    category_id: z.string().uuid(),
    transaction_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    date_status: z.enum(["exact", "unknown"]),
    note: z.string().max(300).default(""),
  })
  .superRefine((val, ctx) => {
    if (val.date_status === "exact" && !val.transaction_date) {
      ctx.addIssue({
        code: "custom",
        path: ["transaction_date"],
        message: "Vui lòng chọn ngày cụ thể cho giao dịch.",
      });
    }
    if (val.date_status === "unknown" && val.transaction_date !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["transaction_date"],
        message: "Vui lòng để trống ngày khi chưa xác định ngày giao dịch.",
      });
    }
  });

function getMonthBounds(monthKey: string): { start: string; end: string } {
  const [y, m] = monthKey.split("-").map((n) => Number.parseInt(n, 10));
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${monthKey}-01`,
    end: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
  };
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
      message: "Vui lòng đăng nhập để xem giao dịch.",
      retryable: false,
    });
  }

  const supabase = auth.supabase;
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const monthParam = url.searchParams.get("month");
  const typeParam = url.searchParams.get("type");
  const categoryIdParam = url.searchParams.get("category_id");
  const dateStatusParam = url.searchParams.get("date_status");
  const qParam = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const validMonth =
    monthParam && monthSchema.safeParse(monthParam).success ? monthParam : null;

  const buildSelectQuery = (includeIcon: boolean) => {
    const sel = includeIcon
      ? "id, request_id, transaction_type, amount_vnd, category_id, transaction_date, date_status, note, input_source, category_source, created_at, categories(id, name, type, icon)"
      : "id, request_id, transaction_type, amount_vnd, category_id, transaction_date, date_status, note, input_source, category_source, created_at, categories(id, name, type)";
    let q = supabase
      .from("transactions")
      .select(sel)
      .order("transaction_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });

    if (typeParam === "expense" || typeParam === "income") {
      q = q.eq("transaction_type", typeParam);
    }
    if (categoryIdParam && uuidSchema.safeParse(categoryIdParam).success) {
      q = q.eq("category_id", categoryIdParam);
    }
    if (dateStatusParam === "exact" || dateStatusParam === "unknown") {
      q = q.eq("date_status", dateStatusParam);
    }
    if (validMonth) {
      const { start, end } = getMonthBounds(validMonth);
      if (dateStatusParam === "exact") {
        q = q.gte("transaction_date", start).lte("transaction_date", end);
      } else if (dateStatusParam !== "unknown") {
        q = q.or(
          `date_status.eq.unknown,and(transaction_date.gte.${start},transaction_date.lte.${end})`
        );
      }
    }
    return q;
  };

  let rawData: Array<Record<string, unknown>> = [];
  const withIconRes = await buildSelectQuery(true);
  if (withIconRes.error) {
    if (!isMissingSchemaFeatureError(withIconRes.error)) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh sách giao dịch.",
        retryable: true,
      });
    }
    const fallbackRes = await buildSelectQuery(false);
    if (fallbackRes.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh sách giao dịch.",
        retryable: true,
      });
    }
    rawData = (fallbackRes.data ?? []) as unknown as Array<Record<string, unknown>>;
  } else {
    rawData = (withIconRes.data ?? []) as unknown as Array<Record<string, unknown>>;
  }

  let rows = rawData.map((row) => {
    const catRaw = Array.isArray(row.categories)
      ? row.categories[0]
      : row.categories;
    const cat =
      catRaw && typeof catRaw === "object"
        ? (catRaw as { name?: unknown; icon?: unknown })
        : null;
    const catName = cat?.name ? String(cat.name) : "Không rõ";
    const txType =
      row.transaction_type === "income"
        ? ("income" as const)
        : ("expense" as const);
    return {
      id: String(row.id),
      request_id: String(row.request_id),
      transaction_type: txType,
      amount_vnd: Number(row.amount_vnd),
      category_id: String(row.category_id),
      category_name: catName,
      category_icon: resolveCategoryIconKey(
        typeof cat?.icon === "string" ? cat.icon : null,
        catName,
        txType
      ),
      transaction_date: row.transaction_date
        ? String(row.transaction_date)
        : null,
      date_status:
        row.date_status === "unknown"
          ? ("unknown" as const)
          : ("exact" as const),
      note: String(row.note ?? ""),
      input_source: String(row.input_source),
      category_source: String(row.category_source),
      created_at: String(row.created_at),
    };
  });

  // Lọc theo tháng: giữ đúng giao dịch `exact` trong tháng; riêng `unknown` luôn tách khối riêng khi không ép exact
  if (monthParam && monthSchema.safeParse(monthParam).success) {
    const { start, end } = getMonthBounds(monthParam);
    rows = rows.filter((r) => {
      if (r.date_status === "unknown") {
        return dateStatusParam !== "exact";
      }
      return (
        r.transaction_date !== null &&
        r.transaction_date >= start &&
        r.transaction_date <= end
      );
    });
  }

  if (qParam) {
    rows = rows.filter(
      (r) =>
        r.note.toLowerCase().includes(qParam) ||
        r.category_name.toLowerCase().includes(qParam)
    );
  }

  return createSuccessResponse({ transactions: rows });
}

export async function POST(request: Request) {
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
      message: "Vui lòng đăng nhập để thêm giao dịch.",
      retryable: false,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = createManualTxSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message:
        firstIssue?.code === "custom"
          ? firstIssue.message
          : "Dữ liệu giao dịch không hợp lệ. Vui lòng kiểm tra lại.",
      retryable: false,
    });
  }

  const payload = parsed.data;
  const requestId = payload.request_id ?? crypto.randomUUID();

  if (
    payload.date_status === "exact" &&
    payload.transaction_date &&
    isFutureVnDate(payload.transaction_date)
  ) {
    return createErrorResponse({
      code: "FUTURE_DATE_BLOCKED",
      message: "Không được phép lưu giao dịch ở ngày tương lai.",
      retryable: false,
      requestId,
    });
  }

  const supabase = auth.supabase;
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
      requestId,
    });
  }

  const { data: catRow } = await supabase
    .from("categories")
    .select("id, type")
    .eq("id", payload.category_id)
    .maybeSingle();

  if (!catRow || catRow.type !== payload.transaction_type) {
    return createErrorResponse({
      code: "INVALID_CATEGORY",
      message: "Danh mục không hợp lệ hoặc không khớp loại thu/chi.",
      retryable: false,
      requestId,
    });
  }

  const { data: inserted, error } = await supabase
    .from("transactions")
    .insert({
      user_id: auth.userId,
      request_id: requestId,
      transaction_type: payload.transaction_type,
      amount_vnd: payload.amount_vnd,
      category_id: payload.category_id,
      transaction_date:
        payload.date_status === "exact" ? payload.transaction_date : null,
      date_status: payload.date_status,
      note: payload.note.trim(),
      input_source: "manual",
      category_source: "manual",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      const { data: existing } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", auth.userId)
        .eq("request_id", requestId)
        .single();
      if (existing) {
        return createSuccessResponse(
          { transaction: existing, idempotentReplay: true },
          200
        );
      }
    }
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể thêm giao dịch.",
      retryable: true,
      requestId,
    });
  }

  return createSuccessResponse(
    { transaction: inserted, idempotentReplay: false },
    201
  );
}

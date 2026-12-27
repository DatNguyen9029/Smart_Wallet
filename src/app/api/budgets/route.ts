import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { resolveCategoryIconKey } from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import { computeBudgetProgress } from "@/lib/rules/budget-calculator";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const uuidSchema = z.string().uuid();

const upsertBudgetSchema = z.object({
  category_id: z.string().uuid(),
  month_key: monthSchema,
  limit_vnd: z.number().int().positive().max(1_000_000_000_000),
});

export async function GET(request: Request) {
  const auth = await getServerAuthContext();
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
      message: "Vui lòng đăng nhập để xem ngân sách.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const rawMonth = url.searchParams.get("month") ?? getTodayVnDate().slice(0, 7);
  if (!monthSchema.safeParse(rawMonth).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tháng không hợp lệ.",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const [y, m] = rawMonth.split("-").map((n) => Number.parseInt(n, 10));
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const startDate = `${rawMonth}-01`;
  const endDate = `${rawMonth}-${String(lastDay).padStart(2, "0")}`;

  const [budgetsRes, txRes] = await Promise.all([
    supabase
      .from("budgets")
      .select("id, category_id, month_key, limit_vnd, categories(name, icon)")
      .eq("month_key", rawMonth),
    supabase
      .from("transactions")
      .select(
        "transaction_type, amount_vnd, category_id, transaction_date, date_status"
      )
      .eq("transaction_type", "expense")
      .eq("date_status", "exact")
      .gte("transaction_date", startDate)
      .lte("transaction_date", endDate),
  ]);

  let rawBudgets: Array<Record<string, unknown>> = [];
  if (budgetsRes.error) {
    if (!isMissingSchemaFeatureError(budgetsRes.error)) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải dữ liệu ngân sách.",
        retryable: true,
      });
    }
    const fallbackBudgetsRes = await supabase
      .from("budgets")
      .select("id, category_id, month_key, limit_vnd, categories(name)")
      .eq("month_key", rawMonth);
    if (fallbackBudgetsRes.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải dữ liệu ngân sách.",
        retryable: true,
      });
    }
    rawBudgets = (fallbackBudgetsRes.data ?? []) as unknown as Array<
      Record<string, unknown>
    >;
  } else {
    rawBudgets = (budgetsRes.data ?? []) as unknown as Array<
      Record<string, unknown>
    >;
  }

  if (txRes.error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể tải dữ liệu ngân sách.",
      retryable: true,
    });
  }

  const budgetInputs = rawBudgets.map((b) => {
    const catRaw = Array.isArray(b.categories) ? b.categories[0] : b.categories;
    const cat =
      catRaw && typeof catRaw === "object"
        ? (catRaw as { name?: unknown; icon?: unknown })
        : null;
    const catName = cat?.name ? String(cat.name) : "Danh mục";
    return {
      id: String(b.id),
      categoryId: String(b.category_id),
      categoryName: catName,
      categoryIcon: resolveCategoryIconKey(
        typeof cat?.icon === "string" ? cat.icon : null,
        catName,
        "expense"
      ),
      monthKey: String(b.month_key),
      limitVnd: Number(b.limit_vnd),
    };
  });

  const txInputs = (txRes.data ?? []).map((t) => ({
    transactionType:
      t.transaction_type === "income"
        ? ("income" as const)
        : ("expense" as const),
    amountVnd: Number(t.amount_vnd),
    categoryId: String(t.category_id),
    transactionDate: t.transaction_date ? String(t.transaction_date) : null,
    dateStatus:
      t.date_status === "unknown"
        ? ("unknown" as const)
        : ("exact" as const),
  }));

  const budgets = computeBudgetProgress(budgetInputs, txInputs, rawMonth);
  return createSuccessResponse({ monthKey: rawMonth, budgets });
}

export async function PUT(request: Request) {
  const auth = await getServerAuthContext();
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
      message: "Vui lòng đăng nhập để đặt ngân sách.",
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

  const parsed = upsertBudgetSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Hạn mức ngân sách phải lớn hơn 0 (đ).",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const { data: cat } = await supabase
    .from("categories")
    .select("id, type")
    .eq("id", parsed.data.category_id)
    .maybeSingle();

  if (!cat || cat.type !== "expense") {
    return createErrorResponse({
      code: "INVALID_CATEGORY",
      message: "Chỉ có thể đặt ngân sách cho danh mục chi tiêu.",
      retryable: false,
    });
  }

  const { data, error } = await supabase
    .from("budgets")
    .upsert(
      {
        user_id: auth.userId,
        category_id: parsed.data.category_id,
        month_key: parsed.data.month_key,
        limit_vnd: parsed.data.limit_vnd,
      },
      { onConflict: "user_id,category_id,month_key" }
    )
    .select("id, category_id, month_key, limit_vnd")
    .single();

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể lưu hạn mức ngân sách.",
      retryable: true,
    });
  }

  return createSuccessResponse({ budget: data });
}

export async function DELETE(request: Request) {
  const auth = await getServerAuthContext();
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
      message: "Vui lòng đăng nhập để xóa ngân sách.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã ngân sách không hợp lệ.",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const { error } = await supabase
    .from("budgets")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xóa ngân sách.",
      retryable: true,
    });
  }

  return createSuccessResponse({ deletedId: id });
}

import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { computeMonthlyReport } from "@/lib/rules/report-calculator";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export async function GET(request: Request) {
  const auth = await getServerAuthContext();
  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình Supabase.",
      retryable: false,
    });
  }
  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập để xem báo cáo.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const rawMonth = url.searchParams.get("month") ?? getTodayVnDate().slice(0, 7);
  if (!monthSchema.safeParse(rawMonth).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tháng không hợp lệ (định dạng YYYY-MM).",
      retryable: false,
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình Supabase client.",
      retryable: false,
    });
  }

  const { data, error } = await supabase
    .from("transactions")
    .select(
      "transaction_type, amount_vnd, category_id, transaction_date, date_status, categories(name)"
    );

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể tải dữ liệu thống kê.",
      retryable: true,
    });
  }

  const inputs = (data ?? []).map((row) => {
    const cat = Array.isArray(row.categories)
      ? row.categories[0]
      : row.categories;
    return {
      transactionType:
        row.transaction_type === "income"
          ? ("income" as const)
          : ("expense" as const),
      amountVnd: Number(row.amount_vnd),
      categoryId: String(row.category_id),
      categoryName: cat?.name ? String(cat.name) : "Không rõ",
      transactionDate: row.transaction_date
        ? String(row.transaction_date)
        : null,
      dateStatus:
        row.date_status === "unknown"
          ? ("unknown" as const)
          : ("exact" as const),
    };
  });

  const report = computeMonthlyReport(inputs, rawMonth);
  return createSuccessResponse({ report });
}

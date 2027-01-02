import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { resolveCategoryIconKey } from "@/lib/categories/icon-catalog";
import { getTodayVnDate } from "@/lib/rules/date-normalizer";
import { computeMonthlyReport } from "@/lib/rules/report-calculator";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import { getServerUserOnlyContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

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
      message: "Vui lòng đăng nhập để xem báo cáo.",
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

  const supabase = auth.supabase;
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  const { start, end } = getMonthBounds(rawMonth);
  const monthOrFilter = `date_status.eq.unknown,and(transaction_date.gte.${start},transaction_date.lte.${end})`;

  const withIconRes = await supabase
    .from("transactions")
    .select(
      "transaction_type, amount_vnd, category_id, transaction_date, date_status, categories(name, icon)"
    )
    .or(monthOrFilter);

  let rawRows: Array<{
    transaction_type: unknown;
    amount_vnd: unknown;
    category_id: unknown;
    transaction_date: unknown;
    date_status: unknown;
    categories: unknown;
  }> = [];

  if (withIconRes.error) {
    if (!isMissingSchemaFeatureError(withIconRes.error)) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải dữ liệu thống kê.",
        retryable: true,
      });
    }
    const fallbackRes = await supabase
      .from("transactions")
      .select(
        "transaction_type, amount_vnd, category_id, transaction_date, date_status, categories(name)"
      )
      .or(monthOrFilter);
    if (fallbackRes.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải dữ liệu thống kê.",
        retryable: true,
      });
    }
    rawRows = fallbackRes.data ?? [];
  } else {
    rawRows = withIconRes.data ?? [];
  }

  const inputs = rawRows.map((row) => {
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
      transactionType: txType,
      amountVnd: Number(row.amount_vnd),
      categoryId: String(row.category_id),
      categoryName: catName,
      categoryIcon: resolveCategoryIconKey(
        typeof cat?.icon === "string" ? cat.icon : null,
        catName,
        txType
      ),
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

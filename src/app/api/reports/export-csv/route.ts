import { z } from "zod";
import { createErrorResponse } from "@/lib/api/errors";
import { buildTransactionsCsv } from "@/lib/rules/csv-exporter";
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
      message: "Vui lòng đăng nhập để xuất file CSV.",
      retryable: false,
    });
  }

  const url = new URL(request.url);
  const monthParam = url.searchParams.get("month");
  const filterMonth =
    monthParam && monthSchema.safeParse(monthParam).success
      ? monthParam
      : null;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình Supabase client.",
      retryable: false,
    });
  }

  // Qua RLS: chỉ xuất giao dịch thuộc user hiện tại (D-14, INV-05)
  const { data, error } = await supabase
    .from("transactions")
    .select(
      "transaction_date, date_status, transaction_type, amount_vnd, input_source, note, categories(name)"
    )
    .order("transaction_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xuất dữ liệu giao dịch.",
      retryable: true,
    });
  }

  const rows = (data ?? [])
    .filter((row) => {
      if (!filterMonth) return true;
      if (row.date_status === "unknown") return true;
      return (
        typeof row.transaction_date === "string" &&
        row.transaction_date.startsWith(`${filterMonth}-`)
      );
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
        note: String(row.note ?? ""),
      };
    });

  const csvContent = buildTransactionsCsv(rows);
  const filename = filterMonth
    ? `vi-thong-minh-${filterMonth}.csv`
    : "vi-thong-minh-tat-ca.csv";

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

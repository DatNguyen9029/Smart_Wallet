import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reorderSchema = z.object({
  ordered_ids: z.array(z.string().uuid()).min(1).max(200),
});

export async function PATCH(request: Request) {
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
      message: "Vui lòng đăng nhập để sắp xếp danh mục.",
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

  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Danh sách mã danh mục cần sắp xếp không hợp lệ.",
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

  // Chỉ chấp nhận ID thuộc phạm vi user được phép nhìn thấy qua RLS (INV-05)
  const { data: visibleCats, error: catErr } = await supabase
    .from("categories")
    .select("id");

  if (catErr) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xác minh danh sách danh mục.",
      retryable: true,
    });
  }

  const allowedSet = new Set((visibleCats ?? []).map((c) => String(c.id)));
  const uniqueOrderedIds = Array.from(new Set(parsed.data.ordered_ids)).filter(
    (id) => allowedSet.has(id)
  );

  if (uniqueOrderedIds.length === 0) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không có danh mục hợp lệ nào để sắp xếp.",
      retryable: false,
    });
  }

  const upsertRows = uniqueOrderedIds.map((categoryId, idx) => ({
    user_id: auth.userId,
    category_id: categoryId,
    sort_order: idx,
  }));

  const { error: upsertErr } = await supabase
    .from("user_category_preferences")
    .upsert(upsertRows, { onConflict: "user_id,category_id" });

  if (upsertErr) {
    if (isMissingSchemaFeatureError(upsertErr)) {
      return createSuccessResponse({
        persisted: "local_only",
        count: uniqueOrderedIds.length,
      });
    }
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể lưu thứ tự danh mục.",
      retryable: true,
    });
  }

  return createSuccessResponse({
    persisted: "database",
    count: uniqueOrderedIds.length,
  });
}

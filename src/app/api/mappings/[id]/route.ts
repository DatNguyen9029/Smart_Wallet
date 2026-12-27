import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
      message: "Vui lòng đăng nhập để xóa quy tắc phân loại.",
      retryable: false,
    });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã quy tắc không hợp lệ.",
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

  const { data, error } = await supabase
    .from("category_mappings")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.userId)
    .eq("is_default", false)
    .select("id")
    .maybeSingle();

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xóa quy tắc phân loại.",
      retryable: true,
    });
  }
  if (!data) {
    return createErrorResponse({
      code: "FORBIDDEN",
      message: "Không thể xóa quy tắc mặc định hoặc không thuộc quyền sở hữu.",
      retryable: false,
    });
  }

  return createSuccessResponse({ deletedId: data.id });
}

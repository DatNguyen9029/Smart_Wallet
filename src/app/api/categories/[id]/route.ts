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
const renameSchema = z.object({
  name: z.string().trim().min(1).max(60),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
      message: "Vui lòng đăng nhập để sửa danh mục.",
      retryable: false,
    });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã danh mục không hợp lệ.",
      retryable: false,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Dữ liệu không phải JSON hợp lệ.",
      retryable: false,
    });
  }

  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tên danh mục phải từ 1–60 ký tự.",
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
    .from("categories")
    .update({ name: parsed.data.name })
    .eq("id", id)
    .eq("user_id", auth.userId)
    .eq("is_default", false)
    .select("id, name, type, is_default")
    .maybeSingle();

  if (error) {
    return createErrorResponse({
      code: error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        error.code === "23505"
          ? "Tên danh mục đã tồn tại."
          : "Không thể sửa danh mục.",
      retryable: false,
    });
  }
  if (!data) {
    return createErrorResponse({
      code: "FORBIDDEN",
      message: "Không thể sửa danh mục mặc định hoặc không thuộc quyền sở hữu.",
      retryable: false,
    });
  }

  return createSuccessResponse({ category: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
      message: "Vui lòng đăng nhập để xóa danh mục.",
      retryable: false,
    });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã danh mục không hợp lệ.",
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
    .from("categories")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.userId)
    .eq("is_default", false)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23503") {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Danh mục đang được dùng trong giao dịch nên không thể xóa.",
        retryable: false,
      });
    }
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xóa danh mục.",
      retryable: true,
    });
  }
  if (!data) {
    return createErrorResponse({
      code: "FORBIDDEN",
      message: "Không thể xóa danh mục mặc định hoặc không thuộc quyền sở hữu.",
      retryable: false,
    });
  }

  return createSuccessResponse({ deletedId: data.id });
}

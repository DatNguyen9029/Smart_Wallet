import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  CATEGORY_ICON_KEYS,
  resolveCategoryIconKey,
} from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();
const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    icon: z.enum(CATEGORY_ICON_KEYS).optional(),
  })
  .refine((val) => val.name !== undefined || val.icon !== undefined, {
    message: "Cần cung cấp tên hoặc biểu tượng để cập nhật.",
  });

export async function PATCH(
  request: Request,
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
      message: "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tên danh mục (1–60 ký tự) hoặc biểu tượng không hợp lệ.",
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

  const updatePayload: { name?: string; icon?: string } = {};
  if (parsed.data.name !== undefined) updatePayload.name = parsed.data.name;
  if (parsed.data.icon !== undefined) updatePayload.icon = parsed.data.icon;

  const updateRes = await supabase
    .from("categories")
    .update(updatePayload)
    .eq("id", id)
    .eq("user_id", auth.userId)
    .eq("is_default", false)
    .select("id, name, type, is_default, icon")
    .maybeSingle();

  if (updateRes.error) {
    if (isMissingSchemaFeatureError(updateRes.error)) {
      if (parsed.data.name === undefined) {
        return createSuccessResponse({
          category: { id, icon: parsed.data.icon },
          iconPersisted: false,
        });
      }
      const fallbackRes = await supabase
        .from("categories")
        .update({ name: parsed.data.name })
        .eq("id", id)
        .eq("user_id", auth.userId)
        .eq("is_default", false)
        .select("id, name, type, is_default")
        .maybeSingle();

      if (fallbackRes.error) {
        return createErrorResponse({
          code: fallbackRes.error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
          message:
            fallbackRes.error.code === "23505"
              ? "Tên danh mục đã tồn tại."
              : "Không thể sửa danh mục.",
          retryable: false,
        });
      }
      if (!fallbackRes.data) {
        return createErrorResponse({
          code: "FORBIDDEN",
          message: "Không thể sửa danh mục mặc định hoặc không thuộc quyền sở hữu.",
          retryable: false,
        });
      }
      return createSuccessResponse({
        category: {
          ...fallbackRes.data,
          icon:
            parsed.data.icon ??
            resolveCategoryIconKey(
              null,
              String(fallbackRes.data.name),
              fallbackRes.data.type === "income" ? "income" : "expense"
            ),
        },
        iconPersisted: false,
      });
    }

    return createErrorResponse({
      code: updateRes.error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        updateRes.error.code === "23505"
          ? "Tên danh mục đã tồn tại."
          : "Không thể sửa danh mục.",
      retryable: false,
    });
  }
  if (!updateRes.data) {
    return createErrorResponse({
      code: "FORBIDDEN",
      message: "Không thể sửa danh mục mặc định hoặc không thuộc quyền sở hữu.",
      retryable: false,
    });
  }

  return createSuccessResponse({
    category: {
      ...updateRes.data,
      icon: resolveCategoryIconKey(
        typeof updateRes.data.icon === "string" ? updateRes.data.icon : null,
        String(updateRes.data.name),
        updateRes.data.type === "income" ? "income" : "expense"
      ),
    },
    iconPersisted: true,
  });
}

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
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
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

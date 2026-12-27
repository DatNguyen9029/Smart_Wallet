import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  CATEGORY_ICON_KEYS,
  resolveCategoryIconKey,
  suggestCategoryIconFromName,
} from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();
const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["expense", "income"]),
  icon: z.enum(CATEGORY_ICON_KEYS).optional(),
});
const updateSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(60).optional(),
    icon: z.enum(CATEGORY_ICON_KEYS).optional(),
  })
  .refine((v) => v.name !== undefined || v.icon !== undefined, {
    message: "Cần truyền tên hoặc icon.",
  });

async function requireAdminClient() {
  const auth = await getServerAuthContext();
  if (!auth.configured) {
    return {
      error: createErrorResponse({
        code: "SERVICE_NOT_CONFIGURED",
        message: "Chưa cấu hình Supabase.",
        retryable: false,
      }),
    };
  }
  if (!auth.authenticated || !auth.userId) {
    return {
      error: createErrorResponse({
        code: "UNAUTHORIZED",
        message: "Yêu cầu đăng nhập.",
        retryable: false,
      }),
    };
  }
  if (!auth.isAdmin) {
    return {
      error: createErrorResponse({
        code: "FORBIDDEN",
        message: "Không có quyền quản trị.",
        retryable: false,
      }),
    };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      error: createErrorResponse({
        code: "SERVICE_NOT_CONFIGURED",
        message: "Chưa cấu hình Supabase client.",
        retryable: false,
      }),
    };
  }
  return { supabase };
}

export async function GET() {
  const guard = await requireAdminClient();
  if (guard.error) return guard.error;

  const res = await guard.supabase
    .from("categories")
    .select("id, name, type, is_default, icon, created_at")
    .eq("is_default", true)
    .order("type", { ascending: true })
    .order("name", { ascending: true });

  if (res.error) {
    if (!isMissingSchemaFeatureError(res.error)) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh mục mặc định.",
        retryable: true,
      });
    }
    const fallback = await guard.supabase
      .from("categories")
      .select("id, name, type, is_default, created_at")
      .eq("is_default", true)
      .order("type", { ascending: true })
      .order("name", { ascending: true });
    if (fallback.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh mục mặc định.",
        retryable: true,
      });
    }
    const categories = (fallback.data ?? []).map((c) => {
      const catType = c.type === "income" ? "income" : "expense";
      return {
        ...c,
        icon: resolveCategoryIconKey(null, String(c.name), catType),
      };
    });
    return createSuccessResponse({ categories });
  }

  const categories = (res.data ?? []).map((c) => {
    const catType = c.type === "income" ? "income" : "expense";
    return {
      ...c,
      icon: resolveCategoryIconKey(
        typeof c.icon === "string" ? c.icon : null,
        String(c.name),
        catType
      ),
    };
  });
  return createSuccessResponse({ categories });
}

export async function POST(request: Request) {
  const guard = await requireAdminClient();
  if (guard.error) return guard.error;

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
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tên danh mục (1–60 ký tự), loại hoặc icon không hợp lệ.",
      retryable: false,
    });
  }

  const chosenIcon =
    parsed.data.icon ??
    suggestCategoryIconFromName(parsed.data.name, parsed.data.type);

  const insertRes = await guard.supabase
    .from("categories")
    .insert({
      user_id: null,
      name: parsed.data.name,
      type: parsed.data.type,
      icon: chosenIcon,
      is_default: true,
    })
    .select("id, name, type, is_default, icon")
    .single();

  if (insertRes.error) {
    if (isMissingSchemaFeatureError(insertRes.error)) {
      const fallback = await guard.supabase
        .from("categories")
        .insert({
          user_id: null,
          name: parsed.data.name,
          type: parsed.data.type,
          is_default: true,
        })
        .select("id, name, type, is_default")
        .single();
      if (fallback.error) {
        return createErrorResponse({
          code: fallback.error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
          message:
            fallback.error.code === "23505"
              ? "Danh mục mặc định này đã tồn tại."
              : "Không thể thêm danh mục mặc định.",
          retryable: false,
        });
      }
      return createSuccessResponse(
        { category: { ...fallback.data, icon: chosenIcon }, iconPersisted: false },
        201
      );
    }
    return createErrorResponse({
      code: insertRes.error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        insertRes.error.code === "23505"
          ? "Danh mục mặc định này đã tồn tại."
          : "Không thể thêm danh mục mặc định.",
      retryable: false,
    });
  }
  return createSuccessResponse({ category: insertRes.data, iconPersisted: true }, 201);
}

export async function PATCH(request: Request) {
  const guard = await requireAdminClient();
  if (guard.error) return guard.error;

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
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã, tên hoặc icon danh mục không hợp lệ.",
      retryable: false,
    });
  }

  const updatePayload: { name?: string; icon?: string } = {};
  if (parsed.data.name !== undefined) updatePayload.name = parsed.data.name;
  if (parsed.data.icon !== undefined) updatePayload.icon = parsed.data.icon;

  const updateRes = await guard.supabase
    .from("categories")
    .update(updatePayload)
    .eq("id", parsed.data.id)
    .eq("is_default", true)
    .select("id, name, type, is_default, icon")
    .maybeSingle();

  if (updateRes.error) {
    if (isMissingSchemaFeatureError(updateRes.error)) {
      if (parsed.data.name === undefined) {
        return createSuccessResponse({
          category: { id: parsed.data.id, icon: parsed.data.icon },
          iconPersisted: false,
        });
      }
      const fallback = await guard.supabase
        .from("categories")
        .update({ name: parsed.data.name })
        .eq("id", parsed.data.id)
        .eq("is_default", true)
        .select("id, name, type, is_default")
        .maybeSingle();
      if (fallback.error || !fallback.data) {
        return createErrorResponse({
          code: "VALIDATION_ERROR",
          message: "Không thể cập nhật danh mục mặc định.",
          retryable: false,
        });
      }
      return createSuccessResponse({
        category: { ...fallback.data, icon: parsed.data.icon ?? null },
        iconPersisted: false,
      });
    }
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không thể cập nhật danh mục mặc định.",
      retryable: false,
    });
  }
  if (!updateRes.data) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không thể cập nhật danh mục mặc định.",
      retryable: false,
    });
  }
  return createSuccessResponse({ category: updateRes.data, iconPersisted: true });
}

export async function DELETE(request: Request) {
  const guard = await requireAdminClient();
  if (guard.error) return guard.error;

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã danh mục không hợp lệ.",
      retryable: false,
    });
  }

  const { error } = await guard.supabase
    .from("categories")
    .delete()
    .eq("id", id)
    .eq("is_default", true);

  if (error) {
    return createErrorResponse({
      code: error.code === "23503" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        error.code === "23503"
          ? "Danh mục đang được tham chiếu nên không thể xóa."
          : "Không thể xóa danh mục mặc định.",
      retryable: false,
    });
  }
  return createSuccessResponse({ deletedId: id });
}

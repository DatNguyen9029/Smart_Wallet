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
const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["expense", "income"]),
});
const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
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

  const { data, error } = await guard.supabase
    .from("categories")
    .select("id, name, type, is_default, created_at")
    .eq("is_default", true)
    .order("type", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể tải danh mục mặc định.",
      retryable: true,
    });
  }
  return createSuccessResponse({ categories: data ?? [] });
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
      message: "Tên danh mục (1–60 ký tự) hoặc loại không hợp lệ.",
      retryable: false,
    });
  }

  const { data, error } = await guard.supabase
    .from("categories")
    .insert({
      user_id: null,
      name: parsed.data.name,
      type: parsed.data.type,
      is_default: true,
    })
    .select("id, name, type, is_default")
    .single();

  if (error) {
    return createErrorResponse({
      code: error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        error.code === "23505"
          ? "Danh mục mặc định này đã tồn tại."
          : "Không thể thêm danh mục mặc định.",
      retryable: false,
    });
  }
  return createSuccessResponse({ category: data }, 201);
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
      message: "Mã hoặc tên danh mục không hợp lệ.",
      retryable: false,
    });
  }

  const { data, error } = await guard.supabase
    .from("categories")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.id)
    .eq("is_default", true)
    .select("id, name, type, is_default")
    .maybeSingle();

  if (error || !data) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không thể cập nhật danh mục mặc định.",
      retryable: false,
    });
  }
  return createSuccessResponse({ category: data });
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

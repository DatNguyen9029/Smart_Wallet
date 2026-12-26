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

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["expense", "income"]),
});

export async function GET() {
  const auth = await getServerAuthContext();
  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình biến môi trường Supabase.",
      retryable: false,
    });
  }
  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập để xem danh mục.",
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
    .select("id, name, type, is_default")
    .order("type", { ascending: true })
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message:
        "Không tải được danh sách danh mục. Kiểm tra đã chạy migration 0001–0003 trên Supabase chưa.",
      retryable: true,
    });
  }

  return createSuccessResponse({ categories: data ?? [] });
}

export async function POST(request: Request) {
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
      message: "Vui lòng đăng nhập để thêm danh mục.",
      retryable: false,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Nội dung yêu cầu không phải JSON hợp lệ.",
      retryable: false,
    });
  }

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tên danh mục (1–60 ký tự) hoặc loại thu/chi không hợp lệ.",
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
    .insert({
      user_id: auth.userId,
      name: parsed.data.name,
      type: parsed.data.type,
      is_default: false,
    })
    .select("id, name, type, is_default")
    .single();

  if (error) {
    if (error.code === "23505") {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: "Tên danh mục cá nhân này đã tồn tại.",
        retryable: false,
      });
    }
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể tạo danh mục mới.",
      retryable: true,
    });
  }

  return createSuccessResponse({ category: data }, 201);
}

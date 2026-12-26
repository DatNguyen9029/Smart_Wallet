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
  match_type: z.enum(["merchant", "keyword"]),
  pattern: z.string().trim().min(1).max(80),
  category_id: z.string().uuid(),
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

  const [mappingsRes, conflictsRes] = await Promise.all([
    guard.supabase
      .from("category_mappings")
      .select("id, match_type, pattern, category_id, categories(name, type)")
      .eq("is_default", true)
      .order("match_type", { ascending: false })
      .order("pattern", { ascending: true }),
    guard.supabase
      .from("ai_logs")
      .select(
        "id, request_id, input_mode, reason_code, category_source, edited_fields, created_at"
      )
      .eq("mapping_conflict", true)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (mappingsRes.error || conflictsRes.error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể tải dữ liệu mapping & xung đột.",
      retryable: true,
    });
  }

  const mappings = (mappingsRes.data ?? []).map((row) => {
    const cat = Array.isArray(row.categories)
      ? row.categories[0]
      : row.categories;
    return {
      id: String(row.id),
      match_type:
        row.match_type === "merchant"
          ? ("merchant" as const)
          : ("keyword" as const),
      pattern: String(row.pattern),
      category_id: String(row.category_id),
      category_name: cat?.name ? String(cat.name) : "Không rõ",
      category_type: cat?.type === "income" ? "income" : "expense",
    };
  });

  return createSuccessResponse({
    mappings,
    conflicts: conflictsRes.data ?? [],
  });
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
      message: "Từ khóa/merchant hoặc danh mục không hợp lệ.",
      retryable: false,
    });
  }

  const { data, error } = await guard.supabase
    .from("category_mappings")
    .insert({
      user_id: null,
      match_type: parsed.data.match_type,
      pattern: parsed.data.pattern,
      category_id: parsed.data.category_id,
      is_default: true,
    })
    .select("id, match_type, pattern, category_id")
    .single();

  if (error) {
    return createErrorResponse({
      code: error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        error.code === "23505"
          ? "Quy tắc mặc định này đã tồn tại."
          : "Không thể thêm quy tắc mặc định.",
      retryable: false,
    });
  }
  return createSuccessResponse({ mapping: data }, 201);
}

export async function DELETE(request: Request) {
  const guard = await requireAdminClient();
  if (guard.error) return guard.error;

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!uuidSchema.safeParse(id).success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Mã quy tắc không hợp lệ.",
      retryable: false,
    });
  }

  const { error } = await guard.supabase
    .from("category_mappings")
    .delete()
    .eq("id", id)
    .eq("is_default", true);

  if (error) {
    return createErrorResponse({
      code: "INTERNAL_ERROR",
      message: "Không thể xóa quy tắc mặc định.",
      retryable: true,
    });
  }
  return createSuccessResponse({ deletedId: id });
}

import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { resolveCategoryIconKey } from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createMappingSchema = z.object({
  match_type: z.enum(["merchant", "keyword"]),
  pattern: z.string().trim().min(1).max(80),
  category_id: z.string().uuid(),
});

export async function GET() {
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
      message: "Vui lòng đăng nhập để xem quy tắc phân loại.",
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

  const withIconRes = await supabase
    .from("category_mappings")
    .select(
      "id, match_type, pattern, category_id, is_default, categories(id, name, type, icon)"
    )
    .order("is_default", { ascending: false })
    .order("match_type", { ascending: false })
    .order("pattern", { ascending: true });

  let rawData: Array<{
    id: unknown;
    match_type: unknown;
    pattern: unknown;
    category_id: unknown;
    is_default: unknown;
    categories: unknown;
  }> = [];

  if (withIconRes.error) {
    if (!isMissingSchemaFeatureError(withIconRes.error)) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải quy tắc phân loại. Vui lòng thử lại.",
        retryable: true,
      });
    }
    const fallbackRes = await supabase
      .from("category_mappings")
      .select(
        "id, match_type, pattern, category_id, is_default, categories(id, name, type)"
      )
      .order("is_default", { ascending: false })
      .order("match_type", { ascending: false })
      .order("pattern", { ascending: true });

    if (fallbackRes.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải quy tắc phân loại. Vui lòng thử lại.",
        retryable: true,
      });
    }
    rawData = fallbackRes.data ?? [];
  } else {
    rawData = withIconRes.data ?? [];
  }

  const mappings = rawData.map((row) => {
    const catRaw = Array.isArray(row.categories)
      ? row.categories[0]
      : row.categories;
    const cat =
      catRaw && typeof catRaw === "object"
        ? (catRaw as { name?: unknown; type?: unknown; icon?: unknown })
        : null;
    const catName = cat?.name ? String(cat.name) : "Không rõ";
    const catType = cat?.type === "income" ? "income" : "expense";
    return {
      id: String(row.id),
      match_type:
        row.match_type === "merchant"
          ? ("merchant" as const)
          : ("keyword" as const),
      pattern: String(row.pattern),
      category_id: String(row.category_id),
      category_name: catName,
      category_type: catType,
      category_icon: resolveCategoryIconKey(
        typeof cat?.icon === "string" ? cat.icon : null,
        catName,
        catType
      ),
      is_default: Boolean(row.is_default),
    };
  });

  return createSuccessResponse({ mappings });
}

export async function POST(request: Request) {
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
      message: "Vui lòng đăng nhập để thêm quy tắc phân loại.",
      retryable: false,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Nội dung yêu cầu không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = createMappingSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Từ khóa/thương hiệu hoặc danh mục không hợp lệ.",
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

  const { data: cat } = await supabase
    .from("categories")
    .select("id")
    .eq("id", parsed.data.category_id)
    .maybeSingle();

  if (!cat) {
    return createErrorResponse({
      code: "INVALID_CATEGORY",
      message: "Danh mục phân loại không tồn tại.",
      retryable: false,
    });
  }

  const { data, error } = await supabase
    .from("category_mappings")
    .insert({
      user_id: auth.userId,
      match_type: parsed.data.match_type,
      pattern: parsed.data.pattern,
      category_id: parsed.data.category_id,
      is_default: false,
    })
    .select("id, match_type, pattern, category_id, is_default")
    .single();

  if (error) {
    return createErrorResponse({
      code: error.code === "23505" ? "VALIDATION_ERROR" : "INTERNAL_ERROR",
      message:
        error.code === "23505"
          ? "Quy tắc phân loại này đã tồn tại."
          : "Không thể thêm quy tắc phân loại.",
      retryable: false,
    });
  }

  return createSuccessResponse({ mapping: data }, 201);
}

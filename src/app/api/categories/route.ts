import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import {
  CATEGORY_ICON_KEYS,
  resolveCategoryIconKey,
  sortCategoriesWithOrder,
  suggestCategoryIconFromName,
} from "@/lib/categories/icon-catalog";
import { isMissingSchemaFeatureError } from "@/lib/supabase/schema-compat";
import {
  createServerSupabaseClient,
  getServerAuthContext,
} from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["expense", "income"]),
  icon: z.enum(CATEGORY_ICON_KEYS).optional(),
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
      message: "Vui lòng đăng nhập để xem danh mục.",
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

  let rawCategories: Array<{
    id: string;
    name: string;
    type: "expense" | "income";
    is_default: boolean;
    icon: string | null;
  }> = [];

  const withIconRes = await supabase
    .from("categories")
    .select("id, name, type, is_default, icon")
    .order("type", { ascending: true })
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });

  if (withIconRes.error) {
    if (!isMissingSchemaFeatureError(withIconRes.error)) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh sách danh mục. Vui lòng thử lại.",
        retryable: true,
      });
    }
    const fallbackRes = await supabase
      .from("categories")
      .select("id, name, type, is_default")
      .order("type", { ascending: true })
      .order("is_default", { ascending: false })
      .order("name", { ascending: true });

    if (fallbackRes.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh sách danh mục. Vui lòng thử lại.",
        retryable: true,
      });
    }

    rawCategories = (fallbackRes.data ?? []).map((c) => {
      const catType = c.type === "income" ? "income" : "expense";
      return {
        id: String(c.id),
        name: String(c.name),
        type: catType,
        is_default: Boolean(c.is_default),
        icon: resolveCategoryIconKey(null, String(c.name), catType),
      };
    });
  } else {
    rawCategories = (withIconRes.data ?? []).map((c) => {
      const catType = c.type === "income" ? "income" : "expense";
      return {
        id: String(c.id),
        name: String(c.name),
        type: catType,
        is_default: Boolean(c.is_default),
        icon: resolveCategoryIconKey(
          typeof c.icon === "string" ? c.icon : null,
          String(c.name),
          catType
        ),
      };
    });
  }

  const orderMap = new Map<string, number>();
  const prefsRes = await supabase
    .from("user_category_preferences")
    .select("category_id, sort_order")
    .eq("user_id", auth.userId);

  if (!prefsRes.error && Array.isArray(prefsRes.data)) {
    for (const row of prefsRes.data) {
      orderMap.set(String(row.category_id), Number(row.sort_order));
    }
  }

  const enriched = sortCategoriesWithOrder(
    rawCategories.map((c) => ({
      ...c,
      sort_order: orderMap.get(c.id) ?? null,
    })),
    orderMap
  );

  return createSuccessResponse({ categories: enriched });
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
      message: "Nội dung yêu cầu không hợp lệ. Vui lòng thử lại.",
      retryable: false,
    });
  }

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Tên danh mục (1–60 ký tự), loại thu/chi hoặc biểu tượng không hợp lệ.",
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

  const chosenIcon =
    parsed.data.icon ??
    suggestCategoryIconFromName(parsed.data.name, parsed.data.type);

  const insertWithIcon = await supabase
    .from("categories")
    .insert({
      user_id: auth.userId,
      name: parsed.data.name,
      type: parsed.data.type,
      icon: chosenIcon,
      is_default: false,
    })
    .select("id, name, type, is_default, icon")
    .single();

  if (insertWithIcon.error) {
    if (isMissingSchemaFeatureError(insertWithIcon.error)) {
      const fallbackInsert = await supabase
        .from("categories")
        .insert({
          user_id: auth.userId,
          name: parsed.data.name,
          type: parsed.data.type,
          is_default: false,
        })
        .select("id, name, type, is_default")
        .single();

      if (fallbackInsert.error) {
        if (fallbackInsert.error.code === "23505") {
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

      return createSuccessResponse(
        {
          category: {
            ...fallbackInsert.data,
            icon: chosenIcon,
            sort_order: null,
          },
          iconPersisted: false,
        },
        201
      );
    }

    if (insertWithIcon.error.code === "23505") {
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

  return createSuccessResponse(
    {
      category: {
        ...insertWithIcon.data,
        icon: resolveCategoryIconKey(
          typeof insertWithIcon.data.icon === "string"
            ? insertWithIcon.data.icon
            : null,
          String(insertWithIcon.data.name),
          insertWithIcon.data.type === "income" ? "income" : "expense"
        ),
        sort_order: null,
      },
      iconPersisted: true,
    },
    201
  );
}

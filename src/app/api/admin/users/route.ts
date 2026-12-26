import { z } from "zod";
import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getServerAuthContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
  role: z.enum(["user", "admin"]).default("user"),
});

const updateRoleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["user", "admin"]),
});

async function requireAdmin() {
  const auth = await getServerAuthContext();
  if (!auth.configured) {
    return {
      error: createErrorResponse({
        code: "SERVICE_NOT_CONFIGURED",
        message: "Chưa cấu hình biến môi trường Supabase.",
        retryable: false,
      }),
    };
  }
  if (!auth.authenticated || !auth.userId) {
    return {
      error: createErrorResponse({
        code: "UNAUTHORIZED",
        message: "Vui lòng đăng nhập bằng tài khoản quản trị.",
        retryable: false,
      }),
    };
  }
  if (!auth.isAdmin) {
    return {
      error: createErrorResponse({
        code: "FORBIDDEN",
        message: "Bạn không có quyền truy cập chức năng quản trị.",
        retryable: false,
      }),
    };
  }
  return { auth };
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  try {
    const admin = createAdminSupabaseClient();
    const [usersRes, rolesRes] = await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 100 }),
      admin.from("user_roles").select("user_id, role"),
    ]);

    if (usersRes.error || rolesRes.error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể tải danh sách người dùng.",
        retryable: true,
      });
    }

    const roleMap = new Map(
      (rolesRes.data ?? []).map((r) => [String(r.user_id), String(r.role)])
    );

    const users = (usersRes.data?.users ?? []).map((u) => ({
      id: u.id,
      email: u.email ?? "",
      role: roleMap.get(u.id) === "admin" ? "admin" : "user",
      emailConfirmed: Boolean(u.email_confirmed_at),
      createdAt: u.created_at,
    }));

    return createSuccessResponse({ users });
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server.",
      retryable: false,
    });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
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

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Email hợp lệ và mật khẩu tối thiểu 6 ký tự là bắt buộc.",
      retryable: false,
    });
  }

  try {
    const admin = createAdminSupabaseClient();
    // D-13: tạo tài khoản với email_confirm: true (không tốn phí SMTP/SMS)
    const { data, error } = await admin.auth.admin.createUser({
      email: parsed.data.email.trim(),
      password: parsed.data.password,
      email_confirm: true,
    });

    if (error || !data.user) {
      return createErrorResponse({
        code: "VALIDATION_ERROR",
        message: error?.message ?? "Không thể tạo tài khoản người dùng.",
        retryable: false,
      });
    }

    await admin.from("user_roles").upsert(
      { user_id: data.user.id, role: parsed.data.role },
      { onConflict: "user_id" }
    );

    return createSuccessResponse(
      {
        user: {
          id: data.user.id,
          email: data.user.email ?? "",
          role: parsed.data.role,
          emailConfirmed: true,
          createdAt: data.user.created_at,
        },
      },
      201
    );
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server.",
      retryable: false,
    });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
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

  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Thông tin cập nhật vai trò không hợp lệ.",
      retryable: false,
    });
  }

  if (
    parsed.data.user_id === guard.auth.userId &&
    parsed.data.role !== "admin"
  ) {
    return createErrorResponse({
      code: "VALIDATION_ERROR",
      message: "Không thể tự thu hồi quyền admin của chính bạn.",
      retryable: false,
    });
  }

  try {
    const admin = createAdminSupabaseClient();
    const { error } = await admin
      .from("user_roles")
      .upsert(
        { user_id: parsed.data.user_id, role: parsed.data.role },
        { onConflict: "user_id" }
      );

    if (error) {
      return createErrorResponse({
        code: "INTERNAL_ERROR",
        message: "Không thể cập nhật vai trò người dùng.",
        retryable: true,
      });
    }

    return createSuccessResponse({
      user_id: parsed.data.user_id,
      role: parsed.data.role,
    });
  } catch {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server.",
      retryable: false,
    });
  }
}

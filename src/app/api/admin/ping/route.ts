import {
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api/errors";
import { getServerAuthContext } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getServerAuthContext();

  if (!auth.configured) {
    return createErrorResponse({
      code: "SERVICE_NOT_CONFIGURED",
      message: "Chưa cấu hình biến môi trường Supabase trên server.",
      retryable: false,
    });
  }

  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Yêu cầu đăng nhập để truy cập tài nguyên quản trị.",
      retryable: false,
    });
  }

  if (!auth.isAdmin) {
    return createErrorResponse({
      code: "FORBIDDEN",
      message: "Bạn không có quyền truy cập endpoint quản trị.",
      retryable: false,
    });
  }

  return createSuccessResponse({
    admin: true,
    userId: auth.userId,
  });
}

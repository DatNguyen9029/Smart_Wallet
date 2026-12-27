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
      message: "Hệ thống tạm thời chưa sẵn sàng. Vui lòng thử lại sau.",
      retryable: false,
    });
  }

  if (!auth.authenticated || !auth.userId) {
    return createErrorResponse({
      code: "UNAUTHORIZED",
      message: "Bạn chưa đăng nhập hoặc phiên làm việc đã hết hạn.",
      retryable: false,
    });
  }

  return createSuccessResponse({
    userId: auth.userId,
    isAdmin: auth.isAdmin,
  });
}

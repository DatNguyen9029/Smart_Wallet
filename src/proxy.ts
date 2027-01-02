import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv } from "@/lib/env";

/**
 * Next.js 16 proxy convention (thay cho middleware.ts).
 * - Đồng bộ cookie phiên Supabase SSR qua getClaims() cho các trang giao diện.
 * - Điều hướng người chưa đăng nhập khỏi /admin và /app/*.
 * - Loại trừ `/api/*` khỏi matcher để tránh xác thực trùng lặp làm tăng độ trễ Voice AI;
 *   mọi Route Handler `/api/*` đều tự kiểm tra JWT & quyền hạn trực tiếp (INV-05, INV-06).
 */
export async function proxy(request: NextRequest) {
  const env = getPublicSupabaseEnv();

  // Cho phép ứng dụng khởi động và hiển thị hướng dẫn cài đặt khi chưa điền .env.local
  if (!env) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = !error && Boolean(data?.claims?.sub);

  const { pathname } = request.nextUrl;
  const isProtectedPage =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/app" ||
    pathname.startsWith("/app/");

  if (isProtectedPage && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicSupabaseEnv } from "@/lib/env";

export interface ServerAuthContext {
  configured: boolean;
  authenticated: boolean;
  userId: string | null;
  email: string | null;
  isAdmin: boolean;
}

export interface GetServerAuthOptions {
  /**
   * Đặt `true` trên các endpoint chỉ dành cho user thường (vd `/api/ai/parse-voice`, `/api/ai/parse-text`)
   * để bỏ qua truy vấn RPC `is_admin()` không cần thiết, tiết kiệm 1 vòng mạng DB (~100-200ms).
   * Mọi endpoint `/admin` và `/api/admin/*` BẮT BUỘC giữ mặc định `false` (INV-06).
   */
  skipAdminCheck?: boolean;
}

/**
 * Tạo Supabase client cho Server Components và Route Handlers (Next.js 16 async cookies).
 * Trả về null nếu chưa cấu hình .env.local.
 */
export async function createServerSupabaseClient() {
  const env = getPublicSupabaseEnv();
  if (!env) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components không ghi trực tiếp cookie; Route Handlers và proxy.ts ghi bình thường.
        }
      },
    },
  });
}

/**
 * Xác thực danh tính và quyền admin phía server (INV-05, INV-06).
 * Không tin user_metadata hoặc dữ liệu client gửi.
 */
export async function getServerAuthContext(
  options?: GetServerAuthOptions
): Promise<ServerAuthContext> {
  const supabase = await createServerSupabaseClient();

  if (!supabase) {
    return {
      configured: false,
      authenticated: false,
      userId: null,
      email: null,
      isAdmin: false,
    };
  }

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  let userId: string | null = null;
  let email: string | null = null;

  if (!claimsError && claimsData?.claims?.sub) {
    userId = claimsData.claims.sub;
    email =
      typeof claimsData.claims.email === "string"
        ? claimsData.claims.email
        : null;
  } else {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return {
        configured: true,
        authenticated: false,
        userId: null,
        email: null,
        isAdmin: false,
      };
    }
    userId = userData.user.id;
    email = userData.user.email ?? null;
  }

  if (options?.skipAdminCheck) {
    return {
      configured: true,
      authenticated: true,
      userId,
      email,
      isAdmin: false,
    };
  }

  // Kiểm tra vai trò admin qua hàm DB SECURITY DEFINER is_admin() (INV-06)
  let isAdmin = false;
  const { data: rpcIsAdmin, error: rpcError } = await supabase.rpc("is_admin");

  if (!rpcError && typeof rpcIsAdmin === "boolean") {
    isAdmin = rpcIsAdmin;
  } else {
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();
    isAdmin = roleRow?.role === "admin";
  }

  return {
    configured: true,
    authenticated: true,
    userId,
    email,
    isAdmin,
  };
}

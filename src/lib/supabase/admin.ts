import { createClient } from "@supabase/supabase-js";
import { getServerSupabaseServiceEnv } from "@/lib/env";

/**
 * Tạo Supabase client dùng service_role key (CHỈ CHẠY TRÊN SERVER — INV-06).
 * Chỉ sử dụng cho tác vụ quản trị đã xác thực is_admin() hoặc schema research được bảo vệ.
 */
export function createAdminSupabaseClient() {
  const env = getServerSupabaseServiceEnv();

  if (!env) {
    throw new Error(
      "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY hoặc NEXT_PUBLIC_SUPABASE_URL trên server."
    );
  }

  return createClient(env.url, env.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

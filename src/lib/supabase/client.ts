import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseEnv } from "@/lib/env";

/**
 * Tạo Supabase client dùng trên trình duyệt (chỉ sử dụng anon/publishable key + RLS).
 */
export function createBrowserSupabaseClient() {
  const env = getPublicSupabaseEnv();

  if (!env) {
    throw new Error(
      "Chưa cấu hình biến môi trường Supabase (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY)."
    );
  }

  return createBrowserClient(env.url, env.anonKey);
}

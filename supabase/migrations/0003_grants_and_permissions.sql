-- ============================================================================
-- Migration 0003: Cấp quyền PostgreSQL (GRANT) khớp với chính sách RLS (INV-05, INV-06)
-- Lý do: Một số project Supabase mới không tự cấp GRANT mặc định cho authenticated/service_role
--        khi bảng tạo qua SQL Editor, gây lỗi 42501 permission denied.
-- Lưu ý bảo mật:
--   - Mọi truy cập của role `authenticated` trên `public.*` VẪN bị kiểm soát chặt bởi RLS
--     đã bật ở migration 0001_init_schema.sql.
--   - Schema `research` CHỈ cấp quyền cho `service_role` (KHÔNG cấp cho anon/authenticated).
-- ============================================================================

-- 1. Schema public
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.categories,
  public.transactions,
  public.category_mappings,
  public.budgets,
  public.ai_logs
TO authenticated, service_role;

-- user_roles: user chỉ được SELECT dòng của chính mình (theo RLS); ghi chỉ qua service_role
GRANT SELECT ON TABLE public.user_roles TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.user_roles TO service_role;

-- Hàm kiểm tra quyền admin
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- Không cấp quyền bảng nghiệp vụ cho anon (fail-closed)
REVOKE ALL PRIVILEGES ON TABLE
  public.user_roles,
  public.categories,
  public.transactions,
  public.category_mappings,
  public.budgets,
  public.ai_logs
FROM anon;

-- 2. Schema research (chỉ truy cập qua server Route Handler bằng service_role)
GRANT USAGE ON SCHEMA research TO service_role;
GRANT ALL PRIVILEGES ON TABLE
  research.participants,
  research.clips,
  research.withdrawal_requests
TO service_role;

REVOKE ALL PRIVILEGES ON SCHEMA research FROM anon, authenticated;

-- ============================================================================
-- Migration 0001: Khởi tạo lược đồ CSDL nghiệp vụ (public) & nghiên cứu (research)
-- Dự án: Ví Thông Minh (Smart Wallet) — Cross-platform PWA
-- Đồng bộ với: SPEC.md (Mục 6), DECISION_REGISTER.md (INV-01..INV-11)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Hàm tiện ích tự động cập nhật cột updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Bảng vai trò người dùng (tách khỏi user_metadata — INV-06)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_roles_updated_at ON public.user_roles;
CREATE TRIGGER trg_user_roles_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. Bảng danh mục Whitelist (mặc định: is_default=true, user_id IS NULL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT categories_default_owner_chk CHECK (
    (is_default = true AND user_id IS NULL) OR
    (is_default = false AND user_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_categories_default_name_type
  ON public.categories (lower(name), type)
  WHERE is_default = true;

CREATE UNIQUE INDEX IF NOT EXISTS ux_categories_user_name_type
  ON public.categories (user_id, lower(name), type)
  WHERE is_default = false;

-- ----------------------------------------------------------------------------
-- 3. Bảng giao dịch (chỉ ghi sau khi người dùng xác nhận — INV-01..INV-04)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('expense', 'income')),
  amount_vnd BIGINT NOT NULL CHECK (amount_vnd > 0),
  category_id UUID NOT NULL REFERENCES public.categories(id),
  transaction_date DATE NULL,
  date_status TEXT NOT NULL CHECK (date_status IN ('exact', 'unknown')),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  input_source TEXT NOT NULL CHECK (input_source IN ('voice_ai', 'text_ai', 'manual')),
  category_source TEXT NOT NULL CHECK (
    category_source IN (
      'merchant_mapping',
      'keyword_mapping',
      'llm_suggestion',
      'fallback_other',
      'user_override',
      'manual'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT transactions_date_consistency_chk CHECK (
    (date_status = 'exact' AND transaction_date IS NOT NULL) OR
    (date_status = 'unknown' AND transaction_date IS NULL)
  ),
  CONSTRAINT transactions_idempotency_uniq UNIQUE (user_id, request_id)
);

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON public.transactions (user_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_status_type
  ON public.transactions (user_id, date_status, transaction_type);

CREATE INDEX IF NOT EXISTS idx_transactions_user_category
  ON public.transactions (user_id, category_id);

-- ----------------------------------------------------------------------------
-- 4. Bảng ánh xạ danh mục (ưu tiên merchant trước keyword — D-10)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  match_type TEXT NOT NULL CHECK (match_type IN ('merchant', 'keyword')),
  pattern TEXT NOT NULL CHECK (char_length(trim(pattern)) BETWEEN 1 AND 80),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mappings_default_owner_chk CHECK (
    (is_default = true AND user_id IS NULL) OR
    (is_default = false AND user_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_mappings_default_pattern
  ON public.category_mappings (match_type, lower(pattern), category_id)
  WHERE is_default = true;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mappings_user_pattern
  ON public.category_mappings (user_id, match_type, lower(pattern), category_id)
  WHERE is_default = false;

CREATE INDEX IF NOT EXISTS idx_mappings_user_match_type
  ON public.category_mappings (user_id, match_type);

-- ----------------------------------------------------------------------------
-- 5. Bảng ngân sách theo danh mục / tháng (YYYY-MM)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  limit_vnd BIGINT NOT NULL CHECK (limit_vnd > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT budgets_user_cat_month_uniq UNIQUE (user_id, category_id, month_key)
);

DROP TRIGGER IF EXISTS trg_budgets_updated_at ON public.budgets;
CREATE TRIGGER trg_budgets_updated_at
  BEFORE UPDATE ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_budgets_user_month
  ON public.budgets (user_id, month_key);

-- ----------------------------------------------------------------------------
-- 6. Bảng nhật ký AI (CẤM lưu audio, transcript, PII, email, signed URL — INV-07)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  input_mode TEXT NOT NULL CHECK (input_mode IN ('voice', 'text')),
  stt_provider TEXT NULL,
  stt_model TEXT NULL,
  llm_provider TEXT NULL,
  llm_model TEXT NULL,
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  lexicon_version TEXT NOT NULL,
  pipeline_status TEXT NOT NULL CHECK (
    pipeline_status IN (
      'ready_for_review',
      'needs_clarification',
      'rejected',
      'failed',
      'confirmed'
    )
  ),
  outcome TEXT NULL CHECK (outcome IN ('extract', 'clarify', 'reject')),
  reason_code TEXT NULL,
  error_code TEXT NULL,
  eval_group TEXT NULL CHECK (
    eval_group IN ('a_correct', 'b_safe_clarify_reject', 'c_wrong_extract', 'd_tech_error')
  ),
  mapping_conflict BOOLEAN NOT NULL DEFAULT false,
  category_source TEXT NULL,
  edited_fields TEXT[] NOT NULL DEFAULT '{}',
  stt_latency_ms INTEGER NULL CHECK (stt_latency_ms >= 0),
  llm_latency_ms INTEGER NULL CHECK (llm_latency_ms >= 0),
  total_latency_ms INTEGER NOT NULL CHECK (total_latency_ms >= 0),
  usage_meta JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_logs_created_at
  ON public.ai_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_logs_user_request
  ON public.ai_logs (user_id, request_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) CHO TOÀN BỘ BẢNG NGHIỆP VỤ (INV-05, INV-06)
-- ============================================================================

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;

-- user_roles: user đọc vai trò của mình; admin đọc danh sách vai trò; ghi qua server (service_role sau khi check is_admin())
DROP POLICY IF EXISTS "user_roles_select_own_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_own_or_admin"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- categories: mọi user đọc được danh mục mặc định và danh mục của mình
DROP POLICY IF EXISTS "categories_select_default_or_own" ON public.categories;
CREATE POLICY "categories_select_default_or_own"
  ON public.categories FOR SELECT
  TO authenticated
  USING (is_default = true OR user_id = auth.uid());

DROP POLICY IF EXISTS "categories_insert_own" ON public.categories;
CREATE POLICY "categories_insert_own"
  ON public.categories FOR INSERT
  TO authenticated
  WITH CHECK (is_default = false AND user_id = auth.uid());

DROP POLICY IF EXISTS "categories_update_own" ON public.categories;
CREATE POLICY "categories_update_own"
  ON public.categories FOR UPDATE
  TO authenticated
  USING (is_default = false AND user_id = auth.uid())
  WITH CHECK (is_default = false AND user_id = auth.uid());

DROP POLICY IF EXISTS "categories_delete_own" ON public.categories;
CREATE POLICY "categories_delete_own"
  ON public.categories FOR DELETE
  TO authenticated
  USING (is_default = false AND user_id = auth.uid());

DROP POLICY IF EXISTS "categories_admin_manage_defaults" ON public.categories;
CREATE POLICY "categories_admin_manage_defaults"
  ON public.categories FOR ALL
  TO authenticated
  USING (is_default = true AND public.is_admin())
  WITH CHECK (is_default = true AND user_id IS NULL AND public.is_admin());

-- transactions: CHỈ chủ sở hữu (user_id = auth.uid()). KHÔNG cấp policy cho admin xem giao dịch cá nhân.
DROP POLICY IF EXISTS "transactions_select_own" ON public.transactions;
CREATE POLICY "transactions_select_own"
  ON public.transactions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "transactions_insert_own" ON public.transactions;
CREATE POLICY "transactions_insert_own"
  ON public.transactions FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "transactions_update_own" ON public.transactions;
CREATE POLICY "transactions_update_own"
  ON public.transactions FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "transactions_delete_own" ON public.transactions;
CREATE POLICY "transactions_delete_own"
  ON public.transactions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- category_mappings: user đọc mặc định + CRUD của mình; admin CRUD mặc định
DROP POLICY IF EXISTS "mappings_select_default_or_own" ON public.category_mappings;
CREATE POLICY "mappings_select_default_or_own"
  ON public.category_mappings FOR SELECT
  TO authenticated
  USING (is_default = true OR user_id = auth.uid());

DROP POLICY IF EXISTS "mappings_insert_own" ON public.category_mappings;
CREATE POLICY "mappings_insert_own"
  ON public.category_mappings FOR INSERT
  TO authenticated
  WITH CHECK (is_default = false AND user_id = auth.uid());

DROP POLICY IF EXISTS "mappings_update_own" ON public.category_mappings;
CREATE POLICY "mappings_update_own"
  ON public.category_mappings FOR UPDATE
  TO authenticated
  USING (is_default = false AND user_id = auth.uid())
  WITH CHECK (is_default = false AND user_id = auth.uid());

DROP POLICY IF EXISTS "mappings_delete_own" ON public.category_mappings;
CREATE POLICY "mappings_delete_own"
  ON public.category_mappings FOR DELETE
  TO authenticated
  USING (is_default = false AND user_id = auth.uid());

DROP POLICY IF EXISTS "mappings_admin_manage_defaults" ON public.category_mappings;
CREATE POLICY "mappings_admin_manage_defaults"
  ON public.category_mappings FOR ALL
  TO authenticated
  USING (is_default = true AND public.is_admin())
  WITH CHECK (is_default = true AND user_id IS NULL AND public.is_admin());

-- budgets: CHỈ chủ sở hữu (user_id = auth.uid())
DROP POLICY IF EXISTS "budgets_select_own" ON public.budgets;
CREATE POLICY "budgets_select_own"
  ON public.budgets FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "budgets_insert_own" ON public.budgets;
CREATE POLICY "budgets_insert_own"
  ON public.budgets FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "budgets_update_own" ON public.budgets;
CREATE POLICY "budgets_update_own"
  ON public.budgets FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "budgets_delete_own" ON public.budgets;
CREATE POLICY "budgets_delete_own"
  ON public.budgets FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ai_logs: user đọc/tạo/cập nhật log của mình; admin được đọc để theo dõi lỗi kỹ thuật
DROP POLICY IF EXISTS "ai_logs_select_own_or_admin" ON public.ai_logs;
CREATE POLICY "ai_logs_select_own_or_admin"
  ON public.ai_logs FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "ai_logs_insert_own" ON public.ai_logs;
CREATE POLICY "ai_logs_insert_own"
  ON public.ai_logs FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "ai_logs_update_own" ON public.ai_logs;
CREATE POLICY "ai_logs_update_own"
  ON public.ai_logs FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ============================================================================
-- SCHEMA NGHIÊN CỨU TÁCH BIỆT (research) — KHÔNG TRỘN VỚI DỮ LIỆU NGHIỆP VỤ
-- Chỉ truy cập qua server Route Handlers với service_role sau khi kiểm tra phiên/consent
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS research;

CREATE TABLE IF NOT EXISTS research.participants (
  participant_code TEXT PRIMARY KEY,
  withdrawal_code_hash TEXT NOT NULL UNIQUE,
  consent_service_accepted BOOLEAN NOT NULL CHECK (consent_service_accepted = true),
  consent_research_accepted BOOLEAN NOT NULL,
  age_18_confirmed BOOLEAN NOT NULL CHECK (age_18_confirmed = true),
  accent_region TEXT NULL CHECK (accent_region IN ('north', 'central', 'south', 'other')),
  split TEXT NOT NULL CHECK (split IN ('dev', 'test', 'pilot')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS research.clips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clip_code TEXT NOT NULL UNIQUE,
  participant_code TEXT NOT NULL REFERENCES research.participants(participant_code) ON DELETE CASCADE,
  sentence_id TEXT NOT NULL,
  split TEXT NOT NULL CHECK (split IN ('dev', 'test', 'oos', 'pilot')),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('clear', 'natural', 'hard', 'oos')),
  device_info TEXT NULL,
  os_info TEXT NULL,
  browser_info TEXT NULL,
  actual_mime TEXT NOT NULL,
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152),
  storage_path TEXT NULL, -- NULL nếu chỉ đồng ý A và đã xóa audio ngay sau STT
  gold_transcript TEXT NULL,
  gold_label JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS research.withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_code_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'completed', 'not_found')),
  third_party_notice_log TEXT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ NULL
);

ALTER TABLE research.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.clips ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- Không tạo policy mở cho anon/authenticated trên schema research (fail-closed mặc định).
-- Lưu ý triển khai Storage (thực hiện qua Supabase Dashboard / API tại Tuần 2):
--   1. Tạo 2 bucket PRIVATE (public = false): 'app-audio' và 'research-audio'
--   2. Chỉ phát hành signed URL có thời hạn <= 300 giây (5 phút), không ghi vào log.

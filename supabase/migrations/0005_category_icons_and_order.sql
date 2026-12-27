-- ============================================================================
-- Migration 0005: Bổ sung cột icon cho danh mục & bảng thứ tự kéo thả theo user
-- Dự án: Ví Thông Minh (Smart Wallet) — Cross-platform PWA
-- Idempotent: có thể chạy lại an toàn nhiều lần trên Supabase SQL Editor.
-- Tuân thủ: INV-05 (RLS cô lập dữ liệu từng user), INV-06 (admin kiểm tra server/DB)
-- ============================================================================

-- 1. Thêm cột icon (nullable) vào public.categories
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS icon TEXT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'categories_icon_length_chk'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    ALTER TABLE public.categories
      ADD CONSTRAINT categories_icon_length_chk
      CHECK (icon IS NULL OR char_length(trim(icon)) BETWEEN 1 AND 40);
  END IF;
END $$;

-- 2. Backfill icon mặc định trực quan cho 12 danh mục Whitelist (chỉ cập nhật dòng mặc định)
UPDATE public.categories SET icon = 'utensils'       WHERE is_default = true AND name = 'Ăn uống'            AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'car'            WHERE is_default = true AND name = 'Di chuyển'          AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'shopping-bag'   WHERE is_default = true AND name = 'Mua sắm'            AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'zap'            WHERE is_default = true AND name = 'Hóa đơn & Tiện ích' AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'home'           WHERE is_default = true AND name = 'Nhà ở & Sinh hoạt'  AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'heart-pulse'    WHERE is_default = true AND name = 'Sức khỏe'           AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'graduation-cap' WHERE is_default = true AND name = 'Học tập'            AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'film'           WHERE is_default = true AND name = 'Giải trí'           AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'wallet'         WHERE is_default = true AND name = 'Chi khác'           AND type = 'expense' AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'banknote'       WHERE is_default = true AND name = 'Lương & Trợ cấp'    AND type = 'income'  AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'gift'           WHERE is_default = true AND name = 'Thưởng & Quà tặng'  AND type = 'income'  AND (icon IS NULL OR icon = '');
UPDATE public.categories SET icon = 'piggy-bank'     WHERE is_default = true AND name = 'Thu khác'           AND type = 'income'  AND (icon IS NULL OR icon = '');

-- 3. Bảng lưu thứ tự sắp xếp danh mục riêng theo từng người dùng (RLS — INV-05)
CREATE TABLE IF NOT EXISTS public.user_category_preferences (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_user_category_prefs_user_order
  ON public.user_category_preferences (user_id, sort_order);

DROP TRIGGER IF EXISTS trg_user_category_preferences_updated_at ON public.user_category_preferences;
CREATE TRIGGER trg_user_category_preferences_updated_at
  BEFORE UPDATE ON public.user_category_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.user_category_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_category_prefs_select_own" ON public.user_category_preferences;
CREATE POLICY "user_category_prefs_select_own"
  ON public.user_category_preferences FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "user_category_prefs_insert_own" ON public.user_category_preferences;
CREATE POLICY "user_category_prefs_insert_own"
  ON public.user_category_preferences FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "user_category_prefs_update_own" ON public.user_category_preferences;
CREATE POLICY "user_category_prefs_update_own"
  ON public.user_category_preferences FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "user_category_prefs_delete_own" ON public.user_category_preferences;
CREATE POLICY "user_category_prefs_delete_own"
  ON public.user_category_preferences FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_category_preferences
  TO authenticated, service_role;

REVOKE ALL PRIVILEGES ON TABLE public.user_category_preferences FROM anon;

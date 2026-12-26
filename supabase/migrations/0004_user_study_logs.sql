-- ============================================================================
-- Migration 0004: Bảng ghi log tự động khảo sát người dùng AB/BA (RQ3)
-- Đồng bộ với: docs/USER_STUDY_PROTOCOL.md
-- Lưu ý bảo mật: Tách biệt trong schema `research`, CHỈ cấp quyền cho `service_role`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS research.user_study_trials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_code TEXT NOT NULL CHECK (user_code ~ '^U-(0[1-9]|10)$'),
  order_group TEXT NOT NULL CHECK (order_group IN ('AB', 'BA')),
  task_id TEXT NOT NULL CHECK (task_id IN ('T1', 'T2', 'T3', 'T4', 'T5')),
  method TEXT NOT NULL CHECK (method IN ('manual', 'voice')),
  completion_time_ms INTEGER NOT NULL CHECK (completion_time_ms >= 0),
  action_count INTEGER NOT NULL CHECK (action_count >= 0),
  ai_wait_ms INTEGER NOT NULL DEFAULT 0 CHECK (ai_wait_ms >= 0),
  edit_count INTEGER NOT NULL DEFAULT 0 CHECK (edit_count >= 0),
  tech_error_count INTEGER NOT NULL DEFAULT 0 CHECK (tech_error_count >= 0),
  field_accuracy BOOLEAN NOT NULL DEFAULT false,
  device_info TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS research.user_study_surveys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_code TEXT NOT NULL CHECK (user_code ~ '^U-(0[1-9]|10)$'),
  order_group TEXT NOT NULL CHECK (order_group IN ('AB', 'BA')),
  q1 SMALLINT NOT NULL CHECK (q1 BETWEEN 1 AND 5),
  q2 SMALLINT NOT NULL CHECK (q2 BETWEEN 1 AND 5),
  q3 SMALLINT NOT NULL CHECK (q3 BETWEEN 1 AND 5),
  q4 SMALLINT NOT NULL CHECK (q4 BETWEEN 1 AND 5),
  q5 SMALLINT NOT NULL CHECK (q5 BETWEEN 1 AND 5),
  open_positive TEXT NOT NULL DEFAULT '' CHECK (char_length(open_positive) <= 500),
  open_improve TEXT NOT NULL DEFAULT '' CHECK (char_length(open_improve) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE research.user_study_trials ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.user_study_surveys ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA research TO service_role;
GRANT ALL PRIVILEGES ON TABLE
  research.user_study_trials,
  research.user_study_surveys
TO service_role;

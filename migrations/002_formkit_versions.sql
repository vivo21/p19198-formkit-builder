-- 版本快照：发布冻结 form_versions；提交绑定版本。
CREATE TABLE IF NOT EXISTS form_versions (
  id SERIAL PRIMARY KEY,
  form_id INTEGER NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  schema JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (form_id, seq)
);

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS version_id INTEGER REFERENCES form_versions(id);

CREATE INDEX IF NOT EXISTS idx_submissions_version ON submissions (version_id, id);

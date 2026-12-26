-- 版本快照（alt 参考解）：约束用独立索引与 ALTER 追加，表列顺序也不同。
CREATE TABLE IF NOT EXISTS form_versions (
  id SERIAL PRIMARY KEY,
  schema JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  seq INTEGER NOT NULL,
  form_id INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_form_versions_form_seq ON form_versions (form_id, seq);
ALTER TABLE form_versions
  ADD CONSTRAINT fk_form_versions_form FOREIGN KEY (form_id) REFERENCES forms(id) ON DELETE CASCADE;

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS version_id INTEGER;
ALTER TABLE submissions
  ADD CONSTRAINT fk_submissions_version FOREIGN KEY (version_id) REFERENCES form_versions(id);
CREATE INDEX IF NOT EXISTS idx_submissions_form_version ON submissions (form_id, version_id);

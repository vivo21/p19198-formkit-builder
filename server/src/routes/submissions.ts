import { Router } from "express";
import { pool } from "../db";
import { stripHidden, validate, type FormSchema, type Values } from "../../../shared/validate";

export const submissionsRouter = Router();

/**
 * 新建提交：版本解析（显式 seq 或最新发布版）→ 按版本快照校验 → 剥离隐藏字段 → 落库绑定版本。
 */
submissionsRouter.post("/api/forms/:id/submissions", async (req, res) => {
  const formId = Number(req.params.id);
  const form = await pool.query("SELECT id FROM forms WHERE id = $1", [formId]);
  if (form.rowCount === 0) return res.status(404).json({ error: "表单不存在" });

  let version: { id: number; seq: number; schema: FormSchema };
  if (req.body?.version !== undefined) {
    const hit = await pool.query(
      "SELECT id, seq, schema FROM form_versions WHERE form_id = $1 AND seq = $2",
      [formId, Number(req.body.version)],
    );
    if (hit.rowCount === 0) return res.status(404).json({ error: "版本不存在" });
    version = { id: hit.rows[0].id, seq: hit.rows[0].seq, schema: hit.rows[0].schema };
  } else {
    const hit = await pool.query(
      "SELECT id, seq, schema FROM form_versions WHERE form_id = $1 ORDER BY seq DESC LIMIT 1",
      [formId],
    );
    if (hit.rowCount === 0) return res.status(409).json({ error: "尚无已发布版本" });
    version = { id: hit.rows[0].id, seq: hit.rows[0].seq, schema: hit.rows[0].schema };
  }

  const values = (req.body?.values ?? {}) as Values;
  const result = validate(version.schema, values);
  if (!result.ok) return res.status(422).json({ errors: result.errors });
  const clean = stripHidden(version.schema, values);

  const ins = await pool.query(
    "INSERT INTO submissions (form_id, version_id, values) VALUES ($1, $2, $3) RETURNING id",
    [formId, version.id, JSON.stringify(clean)],
  );
  res.status(201).json({ id: ins.rows[0].id, version_seq: version.seq });
});

/** 提交回显：schema 取提交绑定版本的冻结快照。 */
submissionsRouter.get("/api/submissions/:id", async (req, res) => {
  const r = await pool.query(
    `SELECT s.id, s.form_id, s.values, s.created_at, v.seq AS version_seq, v.schema
       FROM submissions s JOIN form_versions v ON v.id = s.version_id
      WHERE s.id = $1`,
    [Number(req.params.id)],
  );
  if (r.rowCount === 0) return res.status(404).json({ error: "提交不存在" });
  const row = r.rows[0];
  res.json({
    id: row.id,
    form_id: row.form_id,
    version_seq: row.version_seq,
    schema: row.schema,
    values: row.values,
  });
});

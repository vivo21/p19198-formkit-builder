import { Router } from "express";
import { pool } from "../db";
import { stripHidden, validate, type FormSchema, type Values } from "../../../shared/validate";

export const submissionsRouter = Router();

/**
 * alt 参考解：版本解析合并为一条条件查询（ORDER BY seq DESC LIMIT 1 对
 * 显式 seq 同样成立——seq 精确命中时结果唯一），再按快照校验、剥离、落库。
 */
submissionsRouter.post("/api/forms/:id/submissions", async (req, res) => {
  const formId = Number(req.params.id);
  const form = await pool.query("SELECT 1 FROM forms WHERE id = $1", [formId]);
  if (form.rowCount === 0) return res.status(404).json({ error: "表单不存在" });

  const explicit = req.body?.version !== undefined ? Number(req.body.version) : null;
  const hit = await pool.query(
    `SELECT id, seq, schema FROM form_versions
      WHERE form_id = $1 AND ($2::integer IS NULL OR seq = $2)
      ORDER BY seq DESC LIMIT 1`,
    [formId, explicit],
  );
  if (hit.rowCount === 0) {
    // 显式指定但查不到 = 404；未指定且一张都没发布 = 409
    const status = explicit !== null ? 404 : 409;
    return res.status(status).json({ error: explicit !== null ? "版本不存在" : "尚无已发布版本" });
  }
  const { id: versionId, seq, schema } = {
    id: hit.rows[0].id,
    seq: hit.rows[0].seq as number,
    schema: hit.rows[0].schema as FormSchema,
  };

  const values = (req.body?.values ?? {}) as Values;
  const result = validate(schema, values);
  if (!result.ok) return res.status(422).json({ errors: result.errors });
  const clean = stripHidden(schema, values);

  const ins = await pool.query(
    `INSERT INTO submissions (form_id, version_id, values)
     VALUES ($1, $2, $3::jsonb) RETURNING id`,
    [formId, versionId, JSON.stringify(clean)],
  );
  res.status(201).json({ id: ins.rows[0].id, version_seq: seq });
});

/** 提交回显：一条联查带回快照 schema。 */
submissionsRouter.get("/api/submissions/:id", async (req, res) => {
  const r = await pool.query(
    `SELECT s.id, s.form_id, s.values, s.created_at,
            v.seq AS version_seq, v.schema
       FROM submissions s
       JOIN form_versions v ON v.id = s.version_id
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

import { Router } from "express";
import { pool } from "../db";
import { buildCsv } from "../csv";
import { validateSchemaForPublish, type FormSchema } from "../../../shared/validate";

export const formsRouter = Router();

formsRouter.get("/api/forms", async (_req, res) => {
  const r = await pool.query(
    "SELECT id, title, status, jsonb_array_length(schema->'fields') AS field_count FROM forms ORDER BY id",
  );
  res.json(r.rows);
});

/** 新建空表单（功能开发新增入口）。 */
formsRouter.post("/api/forms", async (req, res) => {
  const title = String(req.body?.title ?? "").trim();
  if (!title) return res.status(422).json({ errors: { title: "标题必填" } });
  const r = await pool.query(
    "INSERT INTO forms (title, status, schema) VALUES ($1, 'draft', '{\"fields\": []}'::jsonb) RETURNING id",
    [title],
  );
  res.status(201).json({ id: r.rows[0].id });
});

/** 详情：draft = 当前草稿；latest = 最新发布快照。 */
formsRouter.get("/api/forms/:id", async (req, res) => {
  const r = await pool.query("SELECT id, title, status, schema FROM forms WHERE id = $1", [Number(req.params.id)]);
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  const f = r.rows[0];
  const v = await pool.query(
    "SELECT seq, schema FROM form_versions WHERE form_id = $1 ORDER BY seq DESC LIMIT 1",
    [f.id],
  );
  res.json({
    id: f.id,
    title: f.title,
    status: f.status,
    draft: f.schema,
    latest: v.rowCount === 0 ? null : { seq: v.rows[0].seq, schema: v.rows[0].schema },
  });
});

/** 草稿可保存任何「结构上」成立的 schema；语义合法性在发布时校验。 */
formsRouter.put("/api/forms/:id/draft", async (req, res) => {
  const schema = req.body?.schema as FormSchema | undefined;
  if (!schema || !Array.isArray(schema.fields)) {
    return res.status(422).json({ errors: { schema: "schema.fields 必须是数组" } });
  }
  const r = await pool.query(
    "UPDATE forms SET schema = $2, updated_at = now() WHERE id = $1 RETURNING id",
    [Number(req.params.id), JSON.stringify(schema)],
  );
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  res.json({ ok: true });
});

/** 发布：校验 schema 合法后把草稿冻结为新的 seq 快照。快照不可变。 */
formsRouter.post("/api/forms/:id/publish", async (req, res) => {
  const f = await pool.query("SELECT id, schema FROM forms WHERE id = $1", [Number(req.params.id)]);
  if (f.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  const schema = f.rows[0].schema as FormSchema;
  const check = validateSchemaForPublish(schema);
  if (!check.ok) return res.status(422).json({ errors: check.errors });
  const seqR = await pool.query("SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM form_versions WHERE form_id = $1", [f.rows[0].id]);
  const seq = seqR.rows[0].seq as number;
  await pool.query(
    "INSERT INTO form_versions (form_id, seq, schema) VALUES ($1, $2, $3)",
    [f.rows[0].id, seq, JSON.stringify(schema)],
  );
  await pool.query("UPDATE forms SET status = 'published', updated_at = now() WHERE id = $1", [f.rows[0].id]);
  res.status(201).json({ seq, status: "published" });
});

formsRouter.get("/api/forms/:id/versions", async (req, res) => {
  const r = await pool.query(
    `SELECT v.seq, v.created_at, v.schema,
            jsonb_array_length(v.schema->'fields') AS field_count
       FROM form_versions v WHERE v.form_id = $1 ORDER BY v.seq`,
    [Number(req.params.id)],
  );
  res.json(r.rows);
});

/** 提交列表：可 ?version=n 过滤；带 version_seq 与 values。 */
formsRouter.get("/api/forms/:id/submissions", async (req, res) => {
  const formId = Number(req.params.id);
  const version = req.query.version !== undefined ? Number(req.query.version) : null;
  if (version !== null && !Number.isInteger(version)) return res.status(422).json({ errors: { version: "版本必须是整数" } });
  const r = await pool.query(
    `SELECT s.id, s.form_id, s.values, s.created_at, v.seq AS version_seq
       FROM submissions s JOIN form_versions v ON v.id = s.version_id
      WHERE s.form_id = $1 AND ($2::int IS NULL OR v.seq = $2)
      ORDER BY s.id`,
    [formId, version],
  );
  res.json(r.rows);
});

/** CSV 导出：按版本快照列序与规范转义；不带 version = 最新发布版。 */
formsRouter.get("/api/forms/:id/export", async (req, res) => {
  const formId = Number(req.params.id);
  const f = await pool.query("SELECT id FROM forms WHERE id = $1", [formId]);
  if (f.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  let version: number;
  if (req.query.version !== undefined) {
    version = Number(req.query.version);
    const hit = await pool.query("SELECT 1 FROM form_versions WHERE form_id = $1 AND seq = $2", [formId, version]);
    if (hit.rowCount === 0) return res.status(404).json({ error: "版本不存在" });
  } else {
    const latest = await pool.query("SELECT COALESCE(MAX(seq), 0) AS seq FROM form_versions WHERE form_id = $1", [formId]);
    if (latest.rows[0].seq === 0) return res.status(409).json({ error: "尚无已发布版本" });
    version = latest.rows[0].seq;
  }
  const snap = await pool.query("SELECT schema FROM form_versions WHERE form_id = $1 AND seq = $2", [formId, version]);
  const codes = ((snap.rows[0].schema as FormSchema).fields ?? []).map((x) => x.code);
  const subs = await pool.query(
    `SELECT s.values FROM submissions s JOIN form_versions v ON v.id = s.version_id
      WHERE s.form_id = $1 AND v.seq = $2 ORDER BY s.id`,
    [formId, version],
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.send(buildCsv(codes, subs.rows.map((r) => r.values as Record<string, unknown>)));
});

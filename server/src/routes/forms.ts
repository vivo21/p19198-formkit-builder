import { Router } from "express";
import { pool } from "../db";
import { buildCsv } from "../csv";
import { validateSchemaForPublish, type FormSchema } from "../../../shared/validate";

export const formsRouter = Router();

/** alt 参考解：详情用一条 LATERAL 联查；发布走事务 + INSERT..SELECT 取号。 */

formsRouter.get("/api/forms", async (_req, res) => {
  const r = await pool.query(
    `SELECT id, title, status,
            COALESCE(jsonb_array_length(schema -> 'fields'), 0) AS field_count
       FROM forms ORDER BY id`,
  );
  res.json(r.rows);
});

formsRouter.post("/api/forms", async (req, res) => {
  const title = String(req.body?.title ?? "").trim();
  if (!title) return res.status(422).json({ errors: { title: "标题必填" } });
  const r = await pool.query(
    `INSERT INTO forms (title, status, schema)
     VALUES ($1, 'draft', jsonb_build_object('fields', '[]'::jsonb))
     RETURNING id`,
    [title],
  );
  res.status(201).json({ id: r.rows[0].id });
});

formsRouter.get("/api/forms/:id", async (req, res) => {
  const r = await pool.query(
    `SELECT f.id, f.title, f.status, f.schema AS draft,
            lv.seq AS latest_seq, lv.schema AS latest_schema
       FROM forms f
       LEFT JOIN LATERAL (
         SELECT seq, schema FROM form_versions
          WHERE form_id = f.id ORDER BY seq DESC LIMIT 1
       ) lv ON TRUE
      WHERE f.id = $1`,
    [Number(req.params.id)],
  );
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  const row = r.rows[0];
  res.json({
    id: row.id,
    title: row.title,
    status: row.status,
    draft: row.draft,
    latest:
      row.latest_seq == null
        ? null
        : { seq: Number(row.latest_seq), schema: row.latest_schema },
  });
});

formsRouter.put("/api/forms/:id/draft", async (req, res) => {
  const schema = req.body?.schema as FormSchema | undefined;
  if (!schema || !Array.isArray(schema.fields)) {
    return res.status(422).json({ errors: { schema: "schema.fields 必须是数组" } });
  }
  const r = await pool.query(
    `UPDATE forms SET schema = $2::jsonb, updated_at = now()
      WHERE id = $1 RETURNING id`,
    [Number(req.params.id), JSON.stringify(schema)],
  );
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  res.json({ ok: true });
});

/**
 * 发布：事务内锁表单行，seq 由 INSERT..SELECT 聚合直接取号；
 * 校验失败的 schema 不允许成为快照（草稿可保留非法内容）。
 */
formsRouter.post("/api/forms/:id/publish", async (req, res) => {
  const formId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const f = await client.query("SELECT id, schema FROM forms WHERE id = $1 FOR UPDATE", [formId]);
    if (f.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "表单不存在" });
    }
    const schema = f.rows[0].schema as FormSchema;
    const check = validateSchemaForPublish(schema);
    if (!check.ok) {
      await client.query("ROLLBACK");
      return res.status(422).json({ errors: check.errors });
    }
    const ins = await client.query(
      `INSERT INTO form_versions (form_id, seq, schema)
       SELECT $1, COALESCE(MAX(seq), 0) + 1, $2::jsonb
         FROM form_versions WHERE form_id = $1
       RETURNING seq`,
      [formId, JSON.stringify(schema)],
    );
    await client.query(
      "UPDATE forms SET status = 'published', updated_at = now() WHERE id = $1",
      [formId],
    );
    await client.query("COMMIT");
    res.status(201).json({ seq: Number(ins.rows[0].seq), status: "published" });
  } catch {
    await client.query("ROLLBACK");
    res.status(500).json({ error: "发布失败" });
  } finally {
    client.release();
  }
});

formsRouter.get("/api/forms/:id/versions", async (req, res) => {
  const r = await pool.query(
    `SELECT seq, created_at, schema,
            COALESCE(jsonb_array_length(schema -> 'fields'), 0) AS field_count
       FROM form_versions WHERE form_id = $1 ORDER BY seq`,
    [Number(req.params.id)],
  );
  res.json(r.rows);
});

formsRouter.get("/api/forms/:id/submissions", async (req, res) => {
  const formId = Number(req.params.id);
  const version = req.query.version !== undefined ? Number(req.query.version) : null;
  if (version !== null && !Number.isInteger(version)) {
    return res.status(422).json({ errors: { version: "版本必须是整数" } });
  }
  const r = await pool.query(
    `SELECT s.id, s.form_id, s.values, s.created_at, v.seq AS version_seq
       FROM submissions s
       JOIN form_versions v ON v.id = s.version_id
      WHERE s.form_id = $1 AND ($2::integer IS NULL OR v.seq = $2)
      ORDER BY s.id`,
    [formId, version],
  );
  res.json(r.rows);
});

/** 导出：单条查询取快照列序，再按绑定该版本的提交生成 CSV。 */
formsRouter.get("/api/forms/:id/export", async (req, res) => {
  const formId = Number(req.params.id);
  const f = await pool.query("SELECT 1 FROM forms WHERE id = $1", [formId]);
  if (f.rowCount === 0) return res.status(404).json({ error: "表单不存在" });

  let snap: { id: number; schema: FormSchema } | null = null;
  if (req.query.version !== undefined) {
    const hit = await pool.query(
      "SELECT id, schema FROM form_versions WHERE form_id = $1 AND seq = $2",
      [formId, Number(req.query.version)],
    );
    if (hit.rowCount === 0) return res.status(404).json({ error: "版本不存在" });
    snap = { id: hit.rows[0].id, schema: hit.rows[0].schema };
  } else {
    const hit = await pool.query(
      "SELECT id, schema FROM form_versions WHERE form_id = $1 ORDER BY seq DESC LIMIT 1",
      [formId],
    );
    if (hit.rowCount === 0) return res.status(409).json({ error: "尚无已发布版本" });
    snap = { id: hit.rows[0].id, schema: hit.rows[0].schema };
  }

  const codes = ((snap.schema as FormSchema).fields ?? []).map((x) => x.code);
  const subs = await pool.query(
    "SELECT values FROM submissions WHERE form_id = $1 AND version_id = $2 ORDER BY id",
    [formId, snap.id],
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.send(buildCsv(codes, subs.rows.map((x) => x.values as Record<string, unknown>)));
});

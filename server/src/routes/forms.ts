import { Router } from "express";
import { pool } from "../db";
import type { FormSchema } from "../../../shared/validate";

export const formsRouter = Router();

/** 表单列表 */
formsRouter.get("/api/forms", async (_req, res) => {
  const r = await pool.query(
    "SELECT id, title, status, jsonb_array_length(schema->'fields') AS field_count FROM forms ORDER BY id",
  );
  res.json(r.rows);
});

/** 表单详情：当前草稿 schema */
formsRouter.get("/api/forms/:id", async (req, res) => {
  const r = await pool.query("SELECT id, title, status, schema FROM forms WHERE id = $1", [Number(req.params.id)]);
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  const f = r.rows[0];
  res.json({ id: f.id, title: f.title, status: f.status, draft: f.schema });
});

/** 保存草稿（直接覆盖 schema） */
formsRouter.put("/api/forms/:id/draft", async (req, res) => {
  const schema = req.body?.schema as FormSchema | undefined;
  if (!schema || !Array.isArray(schema.fields)) return res.status(422).json({ errors: { schema: "schema.fields 必须是数组" } });
  const r = await pool.query(
    "UPDATE forms SET schema = $2, updated_at = now() WHERE id = $1 RETURNING id",
    [Number(req.params.id), JSON.stringify(schema)],
  );
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  res.json({ ok: true });
});

/** 发布：当前实现只切换状态，不冻结快照 */
formsRouter.post("/api/forms/:id/publish", async (req, res) => {
  const r = await pool.query("UPDATE forms SET status = 'published', updated_at = now() WHERE id = $1 RETURNING id, status", [Number(req.params.id)]);
  if (r.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  res.json({ ok: true, status: r.rows[0].status });
});

/** 提交列表 */
formsRouter.get("/api/forms/:id/submissions", async (req, res) => {
  const r = await pool.query(
    "SELECT id, form_id, values, created_at FROM submissions WHERE form_id = $1 ORDER BY id",
    [Number(req.params.id)],
  );
  res.json(r.rows);
});

/** CSV 导出：当前实现按草稿字段顺序拼接，不做转义、不区分版本 */
formsRouter.get("/api/forms/:id/export", async (req, res) => {
  const f = await pool.query("SELECT schema FROM forms WHERE id = $1", [Number(req.params.id)]);
  if (f.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  const schema = f.rows[0].schema as FormSchema;
  const codes = schema.fields.map((x) => x.code);
  const subs = await pool.query("SELECT values FROM submissions WHERE form_id = $1 ORDER BY id", [Number(req.params.id)]);
  const lines = [codes.join(",")];
  for (const row of subs.rows) {
    const v = row.values as Record<string, unknown>;
    lines.push(codes.map((c) => (Array.isArray(v[c]) ? (v[c] as unknown[]).join(",") : String(v[c] ?? ""))).join(","));
  }
  res.setHeader("Content-Type", "text/csv");
  res.send(lines.join("\n") + "\n");
});

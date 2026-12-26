import { Router } from "express";
import { pool } from "../db";
import { validate, type FormSchema, type Values } from "../../../shared/validate";

export const submissionsRouter = Router();

/** 新建提交：当前实现只查必填，不筛隐藏字段、不绑定版本 */
submissionsRouter.post("/api/forms/:id/submissions", async (req, res) => {
  const form = await pool.query("SELECT id, status, schema FROM forms WHERE id = $1", [Number(req.params.id)]);
  if (form.rowCount === 0) return res.status(404).json({ error: "表单不存在" });
  const schema = form.rows[0].schema as FormSchema;
  const values = (req.body?.values ?? {}) as Values;
  const result = validate(schema, values);
  if (!result.ok) return res.status(422).json({ errors: result.errors });
  const ins = await pool.query(
    "INSERT INTO submissions (form_id, values) VALUES ($1, $2) RETURNING id",
    [form.rows[0].id, JSON.stringify(values)],
  );
  res.status(201).json({ id: ins.rows[0].id });
});

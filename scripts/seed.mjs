/**
 * alt 参考解种子：与另一实现同一份数据（SEED=20261225），写法不同——
 * 每表单一条多值 INSERT 批量落 120 行。幂等：TRUNCATE RESTART IDENTITY 后重灌。
 * created_at 从 2026-01-01 起每分钟一条，列表顺序稳定。
 */
import pgPkg from "pg";
import { allValuesByForm } from "./genvals.mjs";
const { Client } = pgPkg;

const DB_URL =
  process.env.FORMKIT_DB_URL ||
  "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit";

const T0 = Date.parse("2026-01-01T00:00:00Z");

(async () => {
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    await client.query("TRUNCATE submissions, form_versions, forms RESTART IDENTITY CASCADE");
    for (const { def, rows } of allValuesByForm()) {
      const f = await client.query(
        "INSERT INTO forms (id, title, status, schema) VALUES ($1, $2, 'published', $3) RETURNING id",
        [def.id, def.title, JSON.stringify(def.schema)],
      );
      const formId = f.rows[0].id;
      const v = await client.query(
        "INSERT INTO form_versions (form_id, seq, schema) VALUES ($1, 1, $2) RETURNING id",
        [formId, JSON.stringify(def.schema)],
      );
      const versionId = v.rows[0].id;

      const params = [];
      const tuples = rows.map((val, i) => {
        params.push(formId, versionId, JSON.stringify(val), new Date(T0 + i * 60_000).toISOString());
        const a = params.length;
        return `($${a - 3}, $${a - 2}, $${a - 1}, $${a})`;
      });
      await client.query(
        `INSERT INTO submissions (form_id, version_id, values, created_at) VALUES ${tuples.join(",")}`,
        params,
      );
    }
    await client.query("SELECT setval('forms_id_seq', 100, true)");
    console.log("seeded 5 forms / 5 versions / 600 submissions (SEED=20261225, batch mode)");
  } finally {
    await client.end();
  }
})().catch((e) => {
  console.error("seed failed:", e.message);
  process.exit(1);
});

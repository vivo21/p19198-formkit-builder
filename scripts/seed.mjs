/**
 * 基线种子：五张表单（schema 内联、status=published）+ 每单 120 条提交，共 600。
 * 幂等：先清表再插。created_at 从 2026-01-01 起每分钟一条，保证列表顺序稳定。
 */
import pgPkg from "pg";
const { Client } = pgPkg;
import { allValuesByForm } from "./genvals.mjs";

const DB_URL =
  process.env.FORMKIT_DB_URL ||
  "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit";

(async () => {
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    await client.query("TRUNCATE submissions, forms RESTART IDENTITY CASCADE");
    for (const { def, rows } of allValuesByForm()) {
      const f = await client.query(
        "INSERT INTO forms (id, title, status, schema) VALUES ($1, $2, 'published', $3) RETURNING id",
        [def.id, def.title, JSON.stringify(def.schema)],
      );
      let t = Date.parse("2026-01-01T00:00:00Z");
      for (const v of rows) {
        await client.query(
          "INSERT INTO submissions (form_id, values, created_at) VALUES ($1, $2, $3)",
          [f.rows[0].id, JSON.stringify(v), new Date(t).toISOString()],
        );
        t += 60_000;
      }
    }
    await client.query("SELECT setval('forms_id_seq', 100, true)");
    console.log("seeded 5 forms / 600 submissions (SEED=20261225)");
  } finally {
    await client.end();
  }
})().catch((e) => {
  console.error("seed failed:", e.message);
  process.exit(1);
});

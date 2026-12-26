#!/usr/bin/env node
/**
 * 按文件名顺序执行 migrations/*.sql；文件内语句均幂等（IF NOT EXISTS），可重复执行。
 * 连接串来自 FORMKIT_DB_URL，缺省回落本机判分库。
 */
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const DB_URL =
  process.env.FORMKIT_DB_URL ||
  "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit";

(async () => {
  const dir = path.join(__dirname, "..", "migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    for (const f of files) {
      const sql = fs.readFileSync(path.join(dir, f), "utf8");
      await client.query(sql);
      console.log(`applied ${f}`);
    }
  } finally {
    await client.end();
  }
})().catch((e) => {
  console.error("migrate failed:", e.message);
  process.exit(1);
});

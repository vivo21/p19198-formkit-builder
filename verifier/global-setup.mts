/**
 * 判分全局编排（每轮 vitest 跑一次）：
 * 重建 formkit 库（drop+create，保证每轮从同一份种子出发）→ 迁移 → 灌合成数据（SEED=20261225）。
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DB_URL =
  process.env.FORMKIT_TEST_DB_URL ||
  "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit";

export default async function globalSetup(): Promise<void> {
  const admin = new pg.Client({ connectionString: DB_URL.replace(/\/formkit(\?|$)/, "/postgres$1") });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS formkit WITH (FORCE)`);
    await admin.query(`CREATE DATABASE formkit`);
  } finally {
    await admin.end();
  }
  console.log("[global-setup] database formkit recreated");

  const env = { ...process.env, FORMKIT_DB_URL: DB_URL };
  execSync("node scripts/migrate.js", { cwd: ROOT, env, stdio: "inherit" });
  execSync("node scripts/seed.mjs", { cwd: ROOT, env, stdio: "inherit" });
}

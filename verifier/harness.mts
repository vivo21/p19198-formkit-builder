/**
 * formkit 判分公共工具。
 * 端口约定：判分器起的进程一律随机空闲端口。
 * 判分库口令 clawhunt123 属本机测试环境约定（见 TASK.md §4），非任何真实凭据。
 */
import { execSync, spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORM_DEFS } from "../scripts/formdefs.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..");

export const DB_URL =
  process.env.FORMKIT_TEST_DB_URL ||
  "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit";

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

/**
 * 每个测试文件开始前把库恢复到种子态（种子脚本自带 TRUNCATE，幂等），
 * 使各文件互不污染、计数断言与文件执行顺序无关。
 */
export function resetDb(): void {
  execSync("node scripts/seed.mjs", {
    cwd: REPO_ROOT,
    env: { ...process.env, FORMKIT_DB_URL: DB_URL },
    stdio: "ignore",
  });
}

export async function waitHttp(url: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (res.status < 500) return;
    } catch {
      /* 未就绪 */
    }
    if (Date.now() > deadline) throw new Error(`waitHttp timeout: ${url}`);
    await new Promise((r) => setTimeout(r, 150));
  }
}

export interface ServerHandle {
  base: string;
  close: () => Promise<void>;
}

/** 启动被测服务端（先 npm run build 产出 dist） */
export async function startServer(): Promise<ServerHandle> {
  const port = await freePort();
  const proc = spawn(process.execPath, ["dist/server/src/server.js"], {
    cwd: REPO_ROOT,
    env: { ...process.env, PORT: String(port), FORMKIT_DB_URL: DB_URL },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logs: string[] = [];
  proc.stdout?.on("data", (d) => logs.push(String(d)));
  proc.stderr?.on("data", (d) => logs.push(String(d)));
  const base = `http://127.0.0.1:${port}`;
  await waitHttp(`${base}/api/healthz`);
  return {
    base,
    close: async () => {
      proc.kill();
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 3000);
        proc.on("exit", () => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: any;
  text: string;
}

export async function api(
  base: string,
  p: string,
  init: { method?: string; body?: unknown; raw?: boolean } = {},
): Promise<ApiResponse> {
  const res = await fetch(base + p, {
    method: init.method ?? "GET",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let body: any = null;
  if (!init.raw) {
    try {
      body = JSON.parse(text);
    } catch {
      /* 非 JSON（CSV 等）由调用方用 raw */
    }
  }
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    headers[k] = v;
  });
  return { status: res.status, headers, body, text };
}

export function def(id: number) {
  const d = FORM_DEFS.find((x) => x.id === id);
  if (!d) throw new Error(`formdef ${id} missing`);
  return d;
}

export function cloneSchema(id: number) {
  return JSON.parse(JSON.stringify(def(id).schema));
}

/** 契约 §3.6 的 CSV 规范实现（判分 oracle，与被测端各自独立） */
export function csvExpect(codes: string[], rows: Record<string, unknown>[]): string {
  const fmt = (v: unknown): string => {
    if (v === undefined || v === null) return "";
    if (Array.isArray(v)) return v.map((x) => String(x)).join("|");
    return String(v);
  };
  const q = (s: string): string => (/["\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [codes.join(",")];
  for (const r of rows) lines.push(codes.map((c) => q(fmt(r[c]))).join(","));
  return lines.join("\n") + "\n";
}

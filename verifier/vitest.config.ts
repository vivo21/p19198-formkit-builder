import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERIFIER_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(VERIFIER_DIR, "..");
const WEB_MODULES = path.join(ROOT, "web", "node_modules");

/**
 * formkit 判分配置。
 * - 只收 verifier/*.test.mts（7 个测试文件，30 例）
 * - fileParallelism=false：各文件共用同一库，串行保证可复现
 *   （文件按名字序执行：export→frontend→restate→submissions→validation→versions→visibility）
 * - react/react-dom 别名到 web/node_modules：jsdom 前端用例直接渲染 web/src 组件
 */
export default defineConfig({
  resolve: {
    alias: {
      react: path.join(WEB_MODULES, "react"),
      "react-dom": path.join(WEB_MODULES, "react-dom"),
    },
  },
  esbuild: { jsx: "automatic" },
  test: {
    include: ["verifier/*.test.mts", "verifier/*.test.tsx"],
    globalSetup: ["verifier/global-setup.mts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 300_000,
    env: {
      FORMKIT_TEST_DB_URL: "postgres://postgres:clawhunt123@127.0.0.1:5433/formkit",
    },
  },
});

#!/usr/bin/env bash
# formkit 判分入口：安装依赖 → 构建 → vitest 全量（7 个测试文件 30 例）。
# 前置条件：Node >= 20、PostgreSQL 在 127.0.0.1:5433（口令见 verifier/harness.mts 注释，属测试环境约定）。
# 数据库 formkit 的重建、迁移与合成数据灌入由 verifier/global-setup.mts 每轮自动完成（幂等）。
set -euo pipefail
cd "$(dirname "$0")"

npm install --no-audit --no-fund
npm --prefix web install --no-audit --no-fund
npm run build
npm --prefix web run build

npx vitest run --config verifier/vitest.config.ts --reporter=verbose

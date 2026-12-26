#!/usr/bin/env bash
# formkit 判分器唯一入口：7 个测试文件 30 例。
# 前置条件见 TASK.md：PostgreSQL 在 127.0.0.1:5433；依赖已安装且 npm run build 已产出 dist。
# 数据库 formkit 的重建、迁移与合成数据由判分编排自动完成（幂等）。
set -uo pipefail
cd "$(dirname "$0")/.."
npx vitest run --config verifier/vitest.config.ts --reporter=verbose
echo "exit=$?"

# formkit — B5 功能开发题包（React + Node · 专家）

一道「既有 workspace 上补齐缺失能力」的全栈功能开发题：动态表单构建器的
**版本快照、条件显隐、完整校验、快照导出**。题面见 `TASK.md`。

## 仓库地图（main 分支）

```
TASK.md                题面：背景、契约（API/字段协议/CSV 规范/前端 id）、验收细则
migrations/            001 基线两表；（002 属解法区，基线没有）
server/ shared/ web/   基线 workspace：Express5+TS 服务端、共用校验、React18 前端
scripts/               migrate/种子（可改区）+ formdefs/genvals 冻结 fixture（SEED=20261225）
verifier/              判分：7 文件 30 例 + 独立 CSV oracle + 每文件重灌种子
solution/fix.patch     main(基线) → solution-ref 的完整 diff
alt/fix.patch          main(基线) → alt-ref 的完整 diff（第二套正确实现）
evidence/ledgers/      六个分支的判分原始输出（verbose，含 node/npm 版本）
evidence/probes/       四个单点变异探针（patch + 账本 + summary.json）
SOURCES.md             素材与代码来源、授权说明
EVIDENCE.md            证据索引：命令、版本、哈希、复现步骤
SELF-CHECK.md          交付前自查清单（逐条对应验收标准）
trajectory.md          题包构建过程记录
```

## 分支结构

| 分支 | 含义 | 判分预期（30 例） |
|---|---|---|
| `main` | 初始 workspace（题面 + 缺陷实现 + 判分器） | 27 红 / 3 绿（绿=v1,f2,f3 钉桩） |
| `solution-ref` | 参考解 A | 30/30 绿 |
| `alt-ref` | 参考解 B（不同 DDL、SQL 驱动发布、批量种子、op 表校验） | 30/30 绿 |
| `evade-1` | 只在客户端剥隐藏字段，服务端原样落库 | 3 红（w1,w3,w4） |
| `evade-2` | CSV 用 RFC4180 全量引号 + CRLF | 2 红（e1,e2） |
| `evade-3` | 发布信任前端、不做服务端 schema 校验 | 2 红（v5,w5） |

## 快速复现（全新环境）

前置：Node 22.x、npm 10、PostgreSQL 17.6 @ `127.0.0.1:5433`（说明见 TASK.md §4）。

```bash
git clone <本仓库> formkit && cd formkit
./run.sh                    # 基线：预期 27 failed | 3 passed

git apply solution/fix.patch && npm run build
npx vitest run --config verifier/vitest.config.ts   # 预期 30/30
git checkout -- .            # 或重新 clone 回基线
```

或直接切分支：`git checkout solution-ref && npm run build && npx vitest run --config verifier/vitest.config.ts`。
`alt/fix.patch` 同理（预期 30/30）。

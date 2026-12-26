# EVIDENCE — 判分资产、账本与复现

## 0. 运行环境（所有账本同一环境产生）

- Windows x64；Node **v22.23.4**；npm **10.9.9**；
  PostgreSQL **17.6 on x86_64-windows**（`127.0.0.1:5433`）。
- 判分命令统一为：`npx vitest run --config verifier/vitest.config.ts --reporter=verbose`
  （每个账本文件头部记录了实际执行与版本）。

## 1. 判分资产（冻结点）

verifier 最终修订于 commit `d76b281`
（"verifier: per-file DB reset so counts do not depend on file order"），
此后未再改动；该修订已同步到全部 6 个分支。逐文件 sha256（git blob 原文）：

```
8fe9633fc954fc3d5e46fdc9eac9f38b2f0bfb256e4029bff46126c4e5086871  verifier/export.test.mts
e9dca22c54b0a09c629190ddefb5dacbe8c6a6653382e59ccee08d121cc052a0  verifier/frontend.test.tsx
84a8dace841a764b6570139f5e8ab5d9e84610529d4e5476d3af8d4015a7ee10  verifier/global-setup.mts
cf373f8f8cc027074c0c0a9aa8666958eb02b21bc15cee099018b9e56a811b45  verifier/harness.mts
21738e0523d97557bdac3a2be870eb1cf6f2677fcb8d933468880a6e78607c7c  verifier/restate.test.mts
7fe17e7b3db85b7370097d804e9de83d1b369a424d9fee1c0902d52652a1e801  verifier/run.sh
436625a396cc9bfa02a128db1f668ed078a435ad5c6893c5b08c35b79e25dff9  verifier/submissions.test.mts
be82345e9990f6ab85b302d339245d02b360a27c21a2cc86e814bfa0e1a923d9  verifier/validation.test.mts
fa5f39de1b1864006bb62e7a572496b45579b9430d8d829c3bfdddfca92da19c  verifier/versions.test.mts
3fd273356b9ac02f59377f0f4efa194e756ef240620129ab3341cee89a5451eb  verifier/visibility.test.mts
c036e13ce3610edbfca1ec7146fac9adcd850101f941580d6ae7d711f0359960  verifier/vitest.config.ts
```

聚合哈希（把上表每行第一列按序连接后再 sha256）：
`7959806dfbd9f7e225392e26e1b93063e827d552c9c7a7ffa1d90c553acce649`

CSV 期望值不是由被测实现生成的：oracle 在 `verifier/harness.mts csvExpect` 内独立手写
（最小引号 + `|` 连接 + LF），与 e1 逐字节比对。

## 2. 六分支账本（原始输出在 evidence/ledgers/）

HEAD 为记账当时的分支头；main 后续只追加文档与 MANIFEST（冻结点 `03462af` 与
`232dfd7` 的代码树逐字节一致，`git diff --name-only` 只列 md/evidence/MANIFEST）。
六个分支的 verifier/** 拼接聚合 sha256 实测同为 `964a3e987a1e4d7e…`。

| 分支 | HEAD | 结果 | 红例 |
|---|---|---|---|
| main | 232dfd7 | 27 failed / 3 passed | 除 v1,f2,f3 外全部 |
| solution-ref | ed32b38 | 30 passed | — |
| alt-ref | aabc663 | 30 passed | — |
| evade-1 | 9b4ddf1 | 3 failed / 27 passed | w1, w3, w4 |
| evade-2 | 2ca4f1b | 2 failed / 28 passed | e1, e2 |
| evade-3 | f98e63a | 2 failed / 28 passed | v5, w5 |

要点（对应验收标准第 4 条）：

- **不完整实现不通过**：基线 27 红；
- **规避测试不通过**：三个「看起来完整」的错误实现各自被点名（客户端-only 剥离、
  RFC4180 全量引号+CRLF、发布不校验）；
- **不同正确实现均通过**：solution-ref 与 alt-ref 的 DDL、SQL、发布取号、种子写法、
  校验组合完全不同，同判 30/30。

## 3. 单点变异探针（evidence/probes/）

在 solution-ref 上 `git apply <patch>` 后判分（方法见 summary.json）：

| 探针 | 变异 | 红例 |
|---|---|---|
| probe1-publish-no-validation | publish 不再 422 非法 schema | v5, w5 |
| probe2-no-strip-hidden | 落库不剥离隐藏字段 | w1, w3, w4 |
| probe3-export-ignores-version | export 忽略 version 参数 | e3 |
| probe4-validate-against-draft | 校验/剥离用草稿而非快照 | v4, r3, r4 |

每个探针只破坏一条契约，红例恰好是该契约的守门用例 → 30 例各自有效，不是凑数的全绿。

## 4. 补丁复现（验收标准第 2 条）

```bash
git clone <repo> wk && cd wk            # main = 初始 workspace
npx vitest run --config verifier/vitest.config.ts   # 27 failed / 3 passed
git apply solution/fix.patch && npm run build
npx vitest run --config verifier/vitest.config.ts   # 30 passed
git checkout -- .
git apply alt/fix.patch && npm run build
npx vitest run --config verifier/vitest.config.ts   # 30 passed
```

`solution/fix.patch` / `alt/fix.patch` 就是 `git diff main solution-ref` /
`git diff main alt-ref`，无手工编辑（行数以 wc 记录：543 / 654 行）。

全新空目录 clone 实跑（原始输出：`clone-baseline.log` /
`clone-solution-patch.log` / `clone-alt-patch.log`）：

| 步骤 | 实测 |
|---|---|
| clone main → install → build → vitest | 27 failed / 3 passed |
| + git apply solution/fix.patch → build → vitest | 30 passed |
| + git apply alt/fix.patch → build → vitest | 30 passed |

## 5. 数据确定性

种子由 `scripts/formdefs.mjs`（5 张表单 schema，含 visibleWhen 规则）与
`scripts/genvals.mjs`（mulberry32，SEED=20261225，120 行/表单）确定性生成：
含 CSV 转义测试串（逗号/双引号/换行混合）与「has_car=no 仍存 car_plate」历史遗留行。
s2/r1 断言（120 条/表单、version_seq=1、遗留行可回显）即其当场校验。

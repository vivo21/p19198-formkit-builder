# trajectory — 题包构建过程

## 1. 选题与切题（2026-12-26）

工单要求「React + Node·功能开发」：既有 workspace + 缺失能力 + 程序化 verifier。
选题=动态表单构建器「formkit」：版本快照是真实产品里最常见又最难拍脑袋写对的一组
行为（不可变性、版本绑定、快照列序），且全部可用 HTTP/字节断言程序化验收，
符合 R19「验收可程序化优先」。

## 2. 契约先行

先写 TASK 契约草稿（§3 七张表：API、字段协议、显隐、绑版、CSV 字节规范、回显、前端 id），
再按契约写 fixture：`formdefs.mjs` 五张表单刻意把三类规则各排一张以上
（F1 eq / F2 notEmpty / F3 eq / F4 in / F5 eq），genvals 混入 CSV 转义串与
「隐藏仍存值」的历史行，让 e1/r1 有素材。SEED=20261225 固定，mulberry32 确定性。

## 3. 判分器先于解法

30 例（v5/w5/q5/s5/r4/e3/f3）先写完，基线 workspace 故意只实现「草稿+裸发布+只查必填+
不转义导出」。钉桩设计：v1（草稿往返）、f2（Fill 校验与回显）、f3（构建器芯片）
在基线即绿——将来解法改坏已有能力就会红，防「推倒重写式作弊」。

## 4. 基线校准

首跑 27 红 / 3 绿，绿=v1,f2,f3，与设计一致。此后基线判分结果成为不变量。

## 5. 参考解 A（solution-ref）

Express5 路由 + 事务外多查询发布；`shared/validate.ts` 单一实现（前后端 import 同一模块，
q5 用「API 错误键 ≡ 直接调用错误键」验证）。30/30。

## 6. 污染事故与判分修复（关键转折）

首轮 solution 跑出 28/30：s2 期望 120 实得 121 —— 多文件共享一份库，
先跑的 validation 文件往 form 4 提交了合法行，**计数断言依赖了文件执行顺序**。
修复=verifier 修订 `resetDb()`（每文件 beforeAll 重灌幂等种子），cherry-pick 到全部分支，
重录全部分支账本。教训：判分器自身也要被「不同执行顺序」这类实现自由度考验。

## 7. 参考解 B（alt-ref）

从 main 分支，只借 A 的文件起点，然后逐层换写法：002 DDL 用独立 UNIQUE 索引 +
ALTER 加外键；发布改为事务内 `INSERT..SELECT MAX(seq)+1 RETURNING`；详情用
LEFT JOIN LATERAL 一条查完；提交版本解析合并为单条条件 SQL；校验用 op 分发表；
种子改批量多值 INSERT；前端 useMemo。踩到一处契约细节：f2 断言错误文案含「必填」，
alt 的 required 文案改为「必填（不能为空）」以同时满足语义与文案钉桩。30/30。

## 8. 规避分支与探针

evade-1/2/3 = 把三种「 plausible 偷懒」做实：只在客户端剥隐藏、CSV 直接全量引号+CRLF、
发布信任前端不校验。再补四个单点变异探针（同一思路的最小 patch），证明每例都是
有牙的：红集恰好等于契约守门集。

## 9. 复现与收口

全新空目录 clone → install → build → 基线 27红/3绿；apply 两份 patch → 各 30/30。
踩坑记录：clone 里漏 `npm run build` 会在 waitHttp 超时（已写入 README/EVIDENCE）；
`.mts` 不做 JSX 变换（f 组文件用 `.tsx`）；ESM import pg 需 default-import 解构；
git checkout -- 不清理 patch 新建的未跟踪文件（复跑 alt 前需 git clean）。

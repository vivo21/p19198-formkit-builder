# SELF-CHECK — 交付前自查（对照工单验收标准逐条）

状态：**自查完成，待主人放行**。在获得明确放行前不推送远端、不 POST solution。

## 1. 验收标准逐条对照

| 工单验收标准 | 自查结论 | 证据 |
|---|---|---|
| 1. 完整「React + Node·功能开发」题：任务说明、初始 workspace、参考解、verifier 齐全 | ✓ | TASK.md；main=初始 workspace；solution-ref+solution/fix.patch 与 alt-ref+alt/fix.patch 双参考解；verifier/ 30 例 |
| 2. 环境能独立启动并稳定复现 | ✓ | 全新空目录 clone 实跑：基线 27红/3绿；solution 补丁 30/30；alt 补丁 30/30（`evidence/ledgers/clone-*.log`）；判分每轮自动重建库 |
| 3. verifier 独立设计复核，覆盖功能与回归，含正确性检查，适用时含交互 | ✓ | 30 例覆盖 §1 能力 A–G；回归=钉桩 v1/f2/f3（基线即绿）；正确性=e1 逐字节 oracle（与实现无关，手写于 harness）；交互=f 组 jsdom 真实渲染与事件 |
| 4. 不完整实现与规避测试不通过；不同正确实现均通过 | ✓ | 不完整：main 27 红。规避：evade-1/2/3 各判红 {w1,w3,w4}/{e1,e2}/{v5,w5}；探针四个变异各自打红对应例。不同正确实现：solution-ref 与 alt-ref（DDL/SQL/种子/校验组织全不同）同判 30/30 |
| 5. 附来源与授权说明 | ✓ | SOURCES.md：原创声明、依赖许可证表（MIT/Apache-2.0）、数据合成说明、AI 训练与改写授权条款 |

## 2. 测试有效性自查（防「测试自证」）

- **新测试对旧实现应失败**：基线 main 上判 27 红，仅钉桩绿 ✓
- **期望值不由被测实现生成**：CSV oracle `csvExpect` 独立手写；v3 字段计数 [6,6,7]
  按 fixture 手推；s2 的 120 由 genvals `N=120` 常量决定 ✓
- **判分分辨力**：四个单点变异探针（evidence/probes/）各自只红对应契约例，
  未出现「怎么改都绿」的摆设用例 ✓
- **文件顺序无关**：harness `resetDb()` 每文件重灌种子（修掉了实测 121≠120 的
  跨文件污染；修复后基线仍 27红/3绿，见 ledger-main.log）✓
- **判分资产跨分支一致**：verifier/** 六分支 sha256 相同（EVIDENCE.md §1 冻结表）✓

## 3. 文案与语言自查

- 契约文案与测试名/断言逐条对应（v/w/q/s/r/e/f 组名与 TASK §5 表一致）；
- 禁词 grep（占位/placeholder/lorem，含代码与测试名）：0 命中；
- 工单无点名文案；题面自拟文案在 TASK.md，判分文案在 verifier 注释，两处互指 §号。

## 4. 已知限制（如实声明）

- 判分前置需先 `npm run build`（harness 以 `dist/` 产物启动服务端）。run.sh 已内置该步；
  直接跳过 build 会在 `waitHttp` 处超时——首次 clone 复跑时实测过这个坑并已写入 README。
- `w1/w3/w4` 对「隐藏字段不留痕」的判定经提交列表与回显两处读取 values；若实现只在
  列表投影时过滤而落库仍留痕，r1 类历史回显语义会被破坏——设计上闭环。
- 前端组件与 shared/validate 的耦合是题面契约（q5 防两份实现），非实现巧合。

## 5. 数字回读

本文件所有数字（27/3、30/30、{w1,w3,w4}、{e1,e2}、{v5,w5}、543/654 行）
均直接回读自 evidence/ 下的原始账本与 wc 输出，无手填。

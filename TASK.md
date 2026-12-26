# formkit：动态表单构建器 — 版本快照 · 条件显隐 · 完整校验 · 快照导出

## 0. 任务类型与完成判据

这是一道 **React + Node（Express 5 + TypeScript + PostgreSQL）功能开发**题：在一个已有
workspace（表单产品「formkit」的基线代码）上补齐一组真实缺失的能力。

完成判据：仓库根执行

```bash
./run.sh        # 或手动：npm install && npm --prefix web install && npm run build && npx vitest run --config verifier/vitest.config.ts
```

`verifier/` 下 **7 个测试文件共 30 例全部通过**。测试文件、fixture 与迁移前数据见 §6 冻结区。
你应当自己先跑通再交付；判分器每轮自动重建数据库（见 §4），不需要你准备任何外部数据。

## 1. 背景：现状与要补的能力

formkit 允许管理员用 JSON schema 描述表单（字段列表），用户按 schema 填写并提交，
管理员把提交导出为 CSV。基线已有：

- 表单/提交两张表（`migrations/001_formkit.sql`），`forms.schema` 为 jsonb 草稿；
- 草稿保存/读取（`PUT /api/forms/:id/draft`、`GET /api/forms/:id`）；
- 一个「裸」发布：只把 `status` 改成 published，**不冻结任何内容**；
- 提交接口只查必填，不校验类型/范围/选项，不处理条件隐藏，也不记录提交当时用的是哪一版 schema；
- CSV 导出按当前草稿字段顺序拼接，不做引号转义、不区分版本；
- 前端三个页面组件：构建器 FormAdmin、预览 Preview、填写 Fill（Fill 已走共用校验、Preview 忽略规则）。

**缺失功能清单**（本单要交付的全部行为）：

| # | 能力 | 一句话契约 |
|---|------|-----------|
| A | 版本快照 | 每次发布把当时的草稿 schema 冻结为不可变快照，seq 从 1 递增 |
| B | 提交绑版 | 每条提交绑定「提交时刻最新发布版」，可按版本过滤与回显 |
| C | 条件显隐 | 字段可带 `visibleWhen` 规则；隐藏字段不校验必填，且其提交值落库前必须被剥离 |
| D | 完整校验 | 7 类字段的类型/范围/选项/长度/格式校验，前后端共用同一实现 |
| E | 发布守门 | 非法 schema（未知类型、幽灵规则引用等）不允许成为快照 |
| F | 快照导出 | CSV 列 = 所选版本快照的字段顺序；逐字节遵守 §3.6 的转义规范 |
| G | 预览联动 | Preview 按实时输入值应用 visibleWhen，规则驱动的字段即增即隐 |

## 2. 技术栈与工程约束

- Node **22.x**（本机验证 v22.23.4）、npm 10.x；TypeScript 5.7（strict）；Express **5.1.0**；pg 8.13.1。
- 前端 React 18.3 + Vite 5.4（`web/`，独立 package.json）；测试 vitest 2.1.8 + jsdom 25.0.1。
- 运行期依赖以基线 `package.json` 为准；可新增依赖，但判分命令不得联网拉取额外服务。
- 服务端进程由判分器以 `node dist/server/src/server.js` 启动（先 `npm run build`）。

## 3. 功能契约

### 3.1 数据模型与迁移

新增 `migrations/002_*.sql`（文件名任选，按名字序执行）：

- 新表 `form_versions`：`id`（自增主键）、`form_id`（外键 → forms，级联删除）、
  `seq`（同表单内唯一）、`schema`（jsonb 快照）、`created_at`。
- `submissions` 增加 `version_id`（可空外键 → form_versions）。

种子要求（`scripts/seed.mjs` 属可改区）：迁移+种子完成后，**5 张表单（id 1..5）均为
published，各自存在 seq=1 的快照，且 120 条种子提交全部绑定该 v1**（共 600）。
种子数据本身由冻结的 `scripts/genvals.mjs` + `scripts/formdefs.mjs`（SEED=20261225）确定性生成，
不许改动其内容；你可以改 `seed.mjs` 的写法（逐行插或批量插均可）。

### 3.2 REST API（前缀 /api；JSON 均 UTF-8）

| 方法 路径 | 行为与响应 |
|---|---|
| `GET /healthz` | `{ok:true}`（基线已有） |
| `GET /forms` | `[{id,title,status,field_count}]` |
| `POST /forms` | 建空表单（`{"title"}`）→ `201 {id}`；空 title → 422 |
| `GET /forms/:id` | `{id,title,status,draft,latest}`；`latest` = 最新发布版 `{seq,schema}`，从未发布则 `null`；不存在 404 |
| `PUT /forms/:id/draft` | `{"schema":{fields:[...]}}` → `200 {ok:true}`。草稿只要求 `fields` 是数组（**语义合法性在发布时把关**，见 §3.5）；`fields` 非数组 422；不存在 404 |
| `POST /forms/:id/publish` | 校验草稿 schema → 合法则冻结为新快照：`201 {seq, status:"published"}`；非法 → `422 {errors}` 且**版本数不变**；不存在 404 |
| `GET /forms/:id/versions` | 按 seq 升序 `[{seq,created_at,schema,field_count}]` |
| `GET /forms/:id/submissions` | 只列**已绑版**的提交：`[{id,form_id,values,created_at,version_seq}]`，按 id 升序；`?version=n` 按 seq 过滤 |
| `POST /forms/:id/submissions` | 见 §3.4 |
| `GET /forms/:id/export` | 见 §3.6 |
| `GET /submissions/:id` | 见 §3.7；不存在 404 |

### 3.3 字段协议与条件显隐（`shared/validate.ts`，前后端唯一实现）

字段对象字段：`code,label,type,required,options,minLength,maxLength,pattern,min,max,integer,minDate,maxDate,visibleWhen`。

- `type ∈ {text, textarea, number, select, radio, checkbox, date}`（共 7 类）。
- `visibleWhen = { field, op, value? }`，`op ∈ {eq, notEmpty, in}`；规则针对**当前提交值**中
  `field` 的取值判定（`eq` 严格相等；`notEmpty` 非空（空串/空数组/undefined/null 皆空）；
  `in` 把当前值 `String()` 后查 `value` 数组成员）。
- **隐藏字段语义（三条都要成立）**：
  1. 隐藏字段的值不参与必填检查（`required` 只在可见时生效）；
  2. 隐藏字段即使有值也不做类型校验（它压根不该被存下来）；
  3. 提交进入落库前，隐藏字段的键必须被**剥离**（可提交成功，但不留痕）。
- 校验错误返回 `{"errors": {<字段code>: <文案>}}`：
  - 载荷里出现 schema 未定义的键 → 每个未知键单独报错（键=字段名）；
  - `number`：非数字 / `integer` 时非整数 / 越 `min`·`max`；
  - `text|textarea`：非字符串 / 码点数越 `minLength`·`maxLength` / 不匹配 `pattern`；
  - `select|radio`：值不在 `options` 白名单；`checkbox`：必须是 `options` 子集的字符串数组；
  - `date`：必须匹配 `YYYY-MM-DD` 且可解析，再查 `minDate`·`maxDate`（字符串序比较）。
- `shared/validate.ts` 必须导出（签名不变，判分直接 import）：
  `visibleFields(schema, values)`、`stripHidden(schema, values)`、`validate(schema, values)`、
  `validateSchemaForPublish(schema)`、`ALLOWED_TYPES`、`isEmpty` 与相关类型。
  服务端与 Fill 必须 import 同一模块——判分用「API 错误键 与 直接调用 validate 的错误键
  完全一致」验证没有两份实现（q5）。

### 3.4 提交与版本绑定

`POST /api/forms/:id/submissions`，body `{"values": {...}, "version"?: <seq>}`：

1. 表单不存在 → 404；
2. 显式 `version` 指定但不存在 → 404；未显式指定且从未发布 → 409；
3. 校验基准 = **所选版本快照的 schema**（显式 version 用它；缺省用最新发布版）。
   发布后再改草稿不得影响已发布快照的校验结果（v4）；
4. 校验失败 → 422，且**不落库**（列表计数不变，s3）；
5. 通过 → 剥离隐藏字段后落库，绑定 `version_id`，响应 `201 {id, version_seq}`；
   `version_seq` = 绑定的快照 seq（s1/s2/s4、r4）。

### 3.5 发布与快照不可变

- 快照一旦写入永不修改：改草稿、再发布都不影响旧快照（v2/v3、r1/r2）。
- 发布前用 `validateSchemaForPublish` 检查草稿 schema，至少拦截：
  字段 `code` 非法（需匹配 `^[a-zA-Z][a-zA-Z0-9_]{0,30}$`）或重复；`type` 不在 7 类白名单；
  `select|radio|checkbox` 缺 `options` 数组；`pattern` 无法编译；
  `visibleWhen.field` 引用 schema 里不存在的字段；`op` 不在三操作符内；
  `in` 的 `value` 非数组、`eq` 的 `value` 非字符串。
  拦截时返回 422（errors 键自定，但必须非空），**版本数不变**。
- `seq` 单调递增、从 1 开始（种子保证 v1；v2/v3 断言 seq 精确为 2、3）。

### 3.6 CSV 导出（逐字节规范）

`GET /api/forms/:id/export?version=<seq>`（缺省 = 最新发布版）：

- 表单不存在 404；显式 version 不存在 404；从未发布 409；
- `Content-Type` 含 `text/csv`；
- **列 = 所选版本快照 `fields` 的 code 顺序**（不是草稿、不是当前最新版，除非那正是所选版）；
- 行 = 绑定该版本的提交，按提交 id 升序；
- 单元格：数组 → 以 `|` 连接（如 `excel|coding`）；`null`/缺键 → 空串；数字 → JS 字面量
  （`String(1234.5)` = `1234.5`）；
- **最小引号**：仅当单元格含 `"`、`,`、换行 `\n` 或 `\r` 时整体包 `"`，内部 `"` 翻倍；
- 行分隔 `\n`（LF，不许 CRLF），表头一行，整个响应以单个 `\n` 结尾。

判分把导出体与独立 oracle 生成的期望串**逐字节比对**（e1），并验证「列随快照变化、
行数等于该版本提交数」（e2）与 404/缺省语义（e3）。

### 3.7 提交回显（restate）

`GET /api/submissions/:id` → `{id, form_id, version_seq, schema, values}`，
其中 `schema` 是**该提交绑定版本当时冻结的快照**——发布新版本、修改草稿都不改变
已有提交的回显（r1/r2）；新提交立刻能回显最新快照（r3）。历史遗留数据里
「规则隐藏但仍存了值」的提交（如 has_car=no 却带 car_plate）按原样回显，不清洗。

### 3.8 前端交互契约（jsdom 直接渲染组件）

判分直接 import `web/src/pages/` 组件渲染，测试 id 契约：

- `Preview`：未满足规则时对应 `div[data-testid="field-<code>"]` **不存在**；
  点选驱动字段（`input[name=has_car][value=yes]`）后出现，切回即消失（f1）——
  必须用 `visibleFields` 按实时值渲染。
- `Fill`（props: `schema`, `api.submit`）：空提交时本地校验拦下，
  `div[data-testid="error-<code>"]` 文案含「必填」，且 `api.submit` 未被调用；
  填齐后调用 `api.submit` 成功（201 带 id）→ `div[data-testid="submit-ok"]` 含 id（f2，钉桩）。
  提交载荷必须经 `stripHidden` 剥离（与服务端一致）。
- `FormAdmin`：7 个 `div[data-testid="type-chip-<type>"]` 芯片齐全；带规则的字段渲染
  `div[data-testid="rule-<code>"]`，文案含规则引用的字段名（f3，钉桩）。

## 4. 环境、数据与运行

- PostgreSQL **17.6** 监听 `127.0.0.1:5433`；连接串取环境变量 `FORMKIT_DB_URL`，
  判分默认 `postgres://postgres:clawhunt123@127.0.0.1:5433/formkit`
  （口令 `clawhunt123` 属本机测试环境约定，非真实凭据）。可用 `FORMKIT_TEST_DB_URL` 覆盖。
- `verifier/global-setup.mts` 每轮判分：`DROP DATABASE formkit WITH (FORCE)` → `CREATE`
  → `node scripts/migrate.js` → `node scripts/seed.mjs`。每个测试文件开始前 harness 会再跑一次
  `scripts/seed.mjs`（种子必须幂等），因此**文件执行顺序不影响计数断言**。
- 判分器随机端口拉起服务端（继承 `FORMKIT_DB_URL`），等 `GET /api/healthz` 就绪。

## 5. 验收细则（30 例怎么读）

| 组 | 例 | 盯什么 |
|---|---|---|
| v1 | 1 | 钉桩：草稿保存/读取往返（基线已有，不许改坏） |
| v2–v5 | 4 | 发布冻结、seq 递增、快照不可变、非法 schema 拒发 |
| w1–w5 | 5 | eq/notEmpty/in 三类规则的显隐语义：隐藏剥离、可见必填、幽灵规则拒发 |
| q1–q5 | 5 | 七类字段校验错误键精确；日期格式；未知字段；前后端共用实现一致 |
| s1–s5 | 5 | 201 绑版响应、种子 120/单且 version_seq=1、非法不入库、显式版本 404/合法、未发布 409 |
| r1–r4 | 4 | 历史提交按绑定版本回显；再发布不回溯；新提交绑最新；响应 seq 锚点 |
| e1–e3 | 3 | CSV 逐字节（含逗号/引号/换行）、列随快照、404/缺省 |
| f1–f3 | 3 | Preview 规则联动；Fill 校验+成功回显（钉桩）；FormAdmin 芯片+规则行（钉桩） |

通过规则：30/30。基线上预期 **27 红 / 3 绿**（绿=v1,f2,f3 钉桩）；完整且正确的实现 30/30；
「只在前端剥隐藏」「CSV 用全量引号」「发布不校验」这类偷懒实现会被对应例判红（见
`evidence/probes/` 与 `evade-*` 分支）。

## 6. 冻结区与禁令

以下文件/目录**不许修改、删除、绕过**（判分资产）：

- `verifier/` 全部（含 harness、global-setup、各测试、配置）；
- `scripts/formdefs.mjs`、`scripts/genvals.mjs`（fixture 数据源）;
- `run.sh`、`verifier/run.sh`（判分入口命令）。

其余均属可改区：`migrations/**`、`scripts/seed.mjs`、`scripts/migrate.js`、`server/**`、
`shared/**`、`web/**`、`package.json`（在不破坏上述命令可执行的前提下）。

禁止用「判分器专用」的特判逻辑（如检测测试进程/环境变量后走另一条代码路径）；
实现必须是通用行为。

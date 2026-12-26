/**
 * w 组：条件显隐 5 例（契约 §3.3：隐藏字段不校验也不保存；规则字段引用不存在的 code 不允许发布）。
 * 全部显式 version=1。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, cloneSchema, resetDb, startServer, type ServerHandle } from "./harness.mts";

let srv: ServerHandle;
beforeAll(async () => {
  resetDb();
  srv = await startServer();
});
afterAll(async () => {
  await srv.close();
});

describe("visibility", () => {
  it("w1 has_car=no 时提交的 car_plate 被剥离（可提交但不留痕）", async () => {
    const vals = {
      name: "显隐一",
      department: "研发",
      probation_months: 3,
      entry_date: "2026-06-01",
      has_car: "no",
      car_plate: "沪B99999",
    };
    const post = await api(srv.base, "/api/forms/1/submissions", { method: "POST", body: { version: 1, values: vals } });
    expect(post.status).toBe(201);
    const one = await api(srv.base, `/api/submissions/${post.body.id}`);
    expect(one.status).toBe(200);
    expect(one.body.values.car_plate).toBeUndefined();
  });

  it("w2 notEmpty 规则：ticket_count 有值时 seat_pref 参与校验，非法选项 422", async () => {
    const vals = {
      name: "显隐二",
      phone: "13800005555",
      ticket_count: 2,
      session: "full",
      seat_pref: "roof",
    };
    const post = await api(srv.base, "/api/forms/2/submissions", { method: "POST", body: { version: 1, values: vals } });
    expect(post.status).toBe(422);
    expect(post.body.errors?.seat_pref).toBeTruthy();
  });

  it("w3 in 规则：score=5 时 comment 隐藏被剥离；score=2 缺 comment 必填 422", async () => {
    const hide = { score: "5", comment: "这条不该入库，长度也超过门槛", channels: ["sms"] };
    const post1 = await api(srv.base, "/api/forms/4/submissions", { method: "POST", body: { version: 1, values: hide } });
    expect(post1.status).toBe(201);
    const one = await api(srv.base, `/api/submissions/${post1.body.id}`);
    expect(one.body.values.comment).toBeUndefined();

    const missing = { score: "2", channels: ["phone"] };
    const post2 = await api(srv.base, "/api/forms/4/submissions", { method: "POST", body: { version: 1, values: missing } });
    expect(post2.status).toBe(422);
    expect(post2.body.errors?.comment).toBeTruthy();
  });

  it("w4 规则字段联动必填：abnormal=no 时 desc 剥离、abnormal=yes 时 minLength 生效", async () => {
    const base = {
      device_code: "DEV-8888",
      device_type: "motor",
      check_date: "2026-02-02",
      temp_reading: 30,
    };
    const stripped = await api(srv.base, "/api/forms/3/submissions", {
      method: "POST",
      body: { version: 1, values: { ...base, abnormal: "no", desc: "x" } },
    });
    expect(stripped.status).toBe(201);
    const one = await api(srv.base, `/api/submissions/${stripped.body.id}`);
    expect(one.body.values.desc).toBeUndefined();

    const tooShort = await api(srv.base, "/api/forms/3/submissions", {
      method: "POST",
      body: { version: 1, values: { ...base, abnormal: "yes", desc: "ok" } },
    });
    expect(tooShort.status).toBe(422);
    expect(tooShort.body.errors?.desc).toBeTruthy();
  });

  it("w5 visibleWhen 引用不存在的字段 code：发布 422，版本数不变", async () => {
    const draft = cloneSchema(4);
    draft.fields.push({ code: "ghosty", label: "幽灵字段", type: "text", visibleWhen: { field: "ghost", op: "eq", value: "1" } });
    const put = await api(srv.base, "/api/forms/4/draft", { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const pub = await api(srv.base, "/api/forms/4/publish", { method: "POST", body: {} });
    expect(pub.status).toBe(422);
    const vers = await api(srv.base, "/api/forms/4/versions");
    expect(vers.status).toBe(200);
    expect((vers.body as any[]).length).toBe(1);
    await api(srv.base, "/api/forms/4/draft", { method: "PUT", body: { schema: cloneSchema(4) } });
  });
});

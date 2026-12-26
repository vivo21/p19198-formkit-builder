/**
 * v 组：版本发布与快照不可变 5 例（契约 §3.2：publish 冻结快照并递增 seq、
 * 发布后改草稿不影响已发布快照、schema 违约不许发布）。以 F2 为主，F2 的种子版为 seq=1。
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

const F2_VALID = {
  name: "版本用例",
  phone: "13800001234",
  ticket_count: 2,
  session: "full",
  seat_pref: "aisle",
};

describe("versions", () => {
  it("v1 草稿保存与读取往返一致（钉桩：基线已有的能力不许被改坏）", async () => {
    const draft = cloneSchema(2);
    draft.fields[0].label = "姓名2";
    const put = await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const got = await api(srv.base, "/api/forms/2");
    expect(got.status).toBe(200);
    expect(got.body.draft.fields[0].label).toBe("姓名2");
    const restore = await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: cloneSchema(2) } });
    expect(restore.status).toBe(200);
  });

  it("v2 发布返回 201 与新 seq，versions 列表出现 seq=1,2", async () => {
    const pub = await api(srv.base, "/api/forms/2/publish", { method: "POST", body: {} });
    expect(pub.status).toBe(201);
    expect(pub.body.seq).toBe(2);
    const vers = await api(srv.base, "/api/forms/2/versions");
    expect(vers.status).toBe(200);
    expect((vers.body as any[]).map((v) => v.seq)).toEqual([1, 2]);
  });

  it("v3 草稿改后二次发布 seq=3，字段计数随快照变化，详情 latest 指向最新", async () => {
    const draft = cloneSchema(2);
    draft.fields.push({ code: "checkin", label: "签到码", type: "text" });
    const put = await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const pub = await api(srv.base, "/api/forms/2/publish", { method: "POST", body: {} });
    expect(pub.status).toBe(201);
    expect(pub.body.seq).toBe(3);
    const vers = await api(srv.base, "/api/forms/2/versions");
    const counts = (vers.body as any[]).map((v) => [v.seq, v.field_count]);
    expect(counts).toEqual([
      [1, 6],
      [2, 6],
      [3, 7],
    ]);
    const got = await api(srv.base, "/api/forms/2");
    expect(got.body.latest.seq).toBe(3);
  });

  it("v4 发布后再改草稿不生效到旧快照：按 v2 提交，草稿里新增的字段仍是未知字段", async () => {
    const draft = cloneSchema(2);
    draft.fields.push({ code: "checkin", label: "签到码", type: "text" });
    draft.fields.push({ code: "audit_note", label: "稽核备注", type: "text" });
    const put = await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const post = await api(srv.base, "/api/forms/2/submissions", {
      method: "POST",
      body: { version: 2, values: { ...F2_VALID, audit_note: "不该通过" } },
    });
    expect(post.status).toBe(422);
    expect(post.body.errors?.audit_note).toBeTruthy();
    const got = await api(srv.base, "/api/forms/2");
    expect(got.body.latest.seq).toBe(3);
    await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: cloneSchema(2) } });
  });

  it("v5 含未知字段类型的草稿不允许发布（422），版本数不变", async () => {
    const bad = { fields: [{ code: "x", label: "X", type: "slider" }] };
    const put = await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: bad } });
    expect(put.status).toBe(200);
    const pub = await api(srv.base, "/api/forms/2/publish", { method: "POST", body: {} });
    expect(pub.status).toBe(422);
    const vers = await api(srv.base, "/api/forms/2/versions");
    expect((vers.body as any[]).length).toBe(3);
    const restore = await api(srv.base, "/api/forms/2/draft", { method: "PUT", body: { schema: cloneSchema(2) } });
    expect(restore.status).toBe(200);
  });
});

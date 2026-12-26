/**
 * r 组：提交回显按版本快照 4 例（契约 §3.5：GET /api/submissions/:id 返回该版本冻结的 schema）。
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

describe("restate", () => {
  let legacyId = 0;
  let legacySeq = 0;
  let newId = 0;

  it("r1 历史提交可按其版本回显：含旧快照字段与被遗留的隐藏值", async () => {
    const list = await api(srv.base, "/api/forms/1/submissions");
    expect(list.status).toBe(200);
    const hit = (list.body as any[]).find((x) => x.values?.has_car === "no" && x.values?.car_plate);
    expect(hit).toBeTruthy();
    legacyId = hit.id;
    const one = await api(srv.base, `/api/submissions/${legacyId}`);
    expect(one.status).toBe(200);
    expect(one.body.version_seq).toBeGreaterThanOrEqual(1);
    legacySeq = one.body.version_seq;
    const codes = (one.body.schema.fields as any[]).map((f) => f.code);
    expect(codes).toContain("car_plate");
    expect(one.body.values.car_plate).toBeTruthy();
  });

  it("r2 再发布新版本后，旧提交仍回显旧快照（car_plate 仍在、新字段不出现）", async () => {
    const draft = cloneSchema(1);
    draft.fields = draft.fields.filter((f: any) => f.code !== "car_plate");
    draft.fields.push({ code: "badge", label: "工牌尺寸", type: "text" });
    const put = await api(srv.base, "/api/forms/1/draft", { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const pub = await api(srv.base, "/api/forms/1/publish", { method: "POST", body: {} });
    expect(pub.status).toBe(201);

    const one = await api(srv.base, `/api/submissions/${legacyId}`);
    expect(one.status).toBe(200);
    expect(one.body.version_seq).toBe(legacySeq);
    const codes = (one.body.schema.fields as any[]).map((f) => f.code);
    expect(codes).toContain("car_plate");
    expect(codes).not.toContain("badge");
    await api(srv.base, "/api/forms/1/draft", { method: "PUT", body: { schema: cloneSchema(1) } });
  });

  it("r3 新提交绑定最新发布版快照（含新字段 badge、不含已删除的 car_plate）", async () => {
    const vals = {
      name: "回显验证",
      department: "运营",
      probation_months: 2,
      entry_date: "2026-03-01",
      has_car: "no",
      badge: "M",
    };
    const post = await api(srv.base, "/api/forms/1/submissions", { method: "POST", body: { values: vals } });
    expect(post.status).toBe(201);
    expect(post.body.id).toBeGreaterThan(0);
    newId = post.body.id as number;
    const one = await api(srv.base, `/api/submissions/${newId}`);
    expect(one.status).toBe(200);
    const codes = (one.body.schema.fields as any[]).map((f) => f.code);
    expect(codes).toContain("badge");
    expect(codes).not.toContain("car_plate");
    expect(one.body.values.badge).toBe("M");
  });

  it("r4 201 响应体 version_seq 等于提交时刻最新发布版", async () => {
    const vers = await api(srv.base, "/api/forms/1/versions");
    expect(vers.status).toBe(200);
    const latest = Math.max(...(vers.body as any[]).map((v) => v.seq));
    const vals = {
      name: "版本锚点",
      department: "设计",
      probation_months: 1,
      entry_date: "2026-04-01",
      has_car: "no",
      badge: "S",
    };
    const post = await api(srv.base, "/api/forms/1/submissions", { method: "POST", body: { values: vals } });
    expect(post.status).toBe(201);
    expect(post.body.version_seq).toBe(latest);
  });
});

/**
 * s 组：提交落库与版本绑定 5 例（契约 §3.4：响应带 version_seq、按版本过滤、非法不入库、
 * 未知版本 404、未发布表单 409）。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, resetDb, startServer, type ServerHandle } from "./harness.mts";

let srv: ServerHandle;
beforeAll(async () => {
  resetDb();
  srv = await startServer();
});
afterAll(async () => {
  await srv.close();
});

const VALID_F5 = {
  invoice_no: "INV-AB12CD",
  amount: 1234.5,
  expense_date: "2025-06-01",
  category: "meal",
  note: "打车费,含逗号备注",
};

describe("submissions", () => {
  it("s1 合法提交 201 返回 id 与 version_seq，列表可查到同版本", async () => {
    const post = await api(srv.base, "/api/forms/5/submissions", { method: "POST", body: { values: VALID_F5 } });
    expect(post.status).toBe(201);
    expect(post.body.id).toBeGreaterThan(0);
    expect(typeof post.body.version_seq).toBe("number");
    expect(post.body.version_seq).toBeGreaterThanOrEqual(1);
    const list = await api(srv.base, "/api/forms/5/submissions");
    expect(list.status).toBe(200);
    const hit = (list.body as any[]).find((x) => x.id === post.body.id);
    expect(hit).toBeTruthy();
    expect(hit.version_seq).toBe(post.body.version_seq);
  });

  it("s2 种子数据 120 条/表单，列表项带 version_seq 与 values", async () => {
    const list = await api(srv.base, "/api/forms/4/submissions");
    expect(list.status).toBe(200);
    const rows = list.body as any[];
    expect(rows.length).toBe(120);
    for (const x of rows) {
      expect(x.version_seq).toBe(1);
      expect(typeof x.values).toBe("object");
    }
  });

  it("s3 非法提交 422 且不入库（列表计数不变）", async () => {
    const bad = { score: "3", channels: ["fax"] };
    const post = await api(srv.base, "/api/forms/4/submissions", { method: "POST", body: { values: bad } });
    expect(post.status).toBe(422);
    expect(post.body.errors?.channels).toBeTruthy();
    const list = await api(srv.base, "/api/forms/4/submissions");
    expect((list.body as any[]).length).toBe(120);
  });

  it("s4 显式 version=99 返回 404；version=1 合法提交绑定版本 1", async () => {
    const nf = await api(srv.base, "/api/forms/5/submissions", { method: "POST", body: { version: 99, values: VALID_F5 } });
    expect(nf.status).toBe(404);
    const ok = await api(srv.base, "/api/forms/5/submissions", { method: "POST", body: { version: 1, values: VALID_F5 } });
    expect(ok.status).toBe(201);
    expect(ok.body.version_seq).toBe(1);
  });

  it("s5 新建表单未发布时提交返回 409，发布后可提交", async () => {
    const created = await api(srv.base, "/api/forms", { method: "POST", body: { title: "临时表单" } });
    expect(created.status).toBe(201);
    const fid = created.body.id as number;
    const blocked = await api(srv.base, `/api/forms/${fid}/submissions`, { method: "POST", body: { values: { x: 1 } } });
    expect(blocked.status).toBe(409);
    const draft = { fields: [{ code: "x", label: "X", type: "number", required: true }] };
    const put = await api(srv.base, `/api/forms/${fid}/draft`, { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const pub = await api(srv.base, `/api/forms/${fid}/publish`, { method: "POST", body: {} });
    expect(pub.status).toBe(201);
    const post = await api(srv.base, `/api/forms/${fid}/submissions`, { method: "POST", body: { values: { x: 3 } } });
    expect(post.status).toBe(201);
    expect(post.body.version_seq).toBe(1);
  });
});

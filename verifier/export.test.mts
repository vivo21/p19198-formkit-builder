/**
 * e 组：CSV 导出 3 例（契约 §3.6：版本快照列序、RFC4180 最小引号、LF 结尾）。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, cloneSchema, csvExpect, resetDb, startServer, type ServerHandle } from "./harness.mts";

let srv: ServerHandle;
beforeAll(async () => {
  resetDb();
  srv = await startServer();
});
afterAll(async () => {
  await srv.close();
});

describe("export", () => {
  it("e1 version=1 导出逐字节一致（逗号/双引号/换行按规范转义）", async () => {
    const vers = await api(srv.base, "/api/forms/1/versions");
    expect(vers.status).toBe(200);
    const snap = (vers.body as any[]).find((x) => x.seq === 1);
    expect(snap?.schema?.fields?.length).toBeGreaterThan(0);
    const subs = await api(srv.base, "/api/forms/1/submissions?version=1");
    expect(subs.status).toBe(200);
    const rows = (subs.body as any[])
      .filter((x) => x.version_seq === 1)
      .sort((a, b) => a.id - b.id)
      .map((x) => x.values);
    expect(rows.length).toBeGreaterThanOrEqual(120);
    const expected = csvExpect(snap.schema.fields.map((f: any) => f.code), rows);
    const res = await api(srv.base, "/api/forms/1/export?version=1", { raw: true });
    expect(res.status).toBe(200);
    expect(String(res.headers?.["content-type"] ?? "")).toContain("text/csv");
    expect(res.text).toBe(expected);
  });

  it("e2 发布 v2 后按新快照导出：列不同、行数等于该版本提交", async () => {
    const draft = cloneSchema(1);
    draft.fields = draft.fields.filter((f: any) => f.code !== "car_plate");
    draft.fields.push({ code: "badge", label: "工牌尺寸", type: "text" });
    const put = await api(srv.base, "/api/forms/1/draft", { method: "PUT", body: { schema: draft } });
    expect(put.status).toBe(200);
    const pub = await api(srv.base, "/api/forms/1/publish", { method: "POST", body: {} });
    expect(pub.status).toBe(201);
    const seq2 = pub.body.seq as number;
    expect(seq2).toBeGreaterThanOrEqual(2);

    const vals = {
      name: "导出测试",
      department: "研发",
      probation_months: 3,
      entry_date: "2026-02-01",
      has_car: "no",
      skills: ["excel"],
      badge: "L",
    };
    const sub = await api(srv.base, "/api/forms/1/submissions", { method: "POST", body: { values: vals } });
    expect(sub.status).toBe(201);

    const vers = await api(srv.base, "/api/forms/1/versions");
    const snap = (vers.body as any[]).find((x) => x.seq === seq2);
    const codes = snap.schema.fields.map((f: any) => f.code);
    expect(codes).not.toContain("car_plate");
    expect(codes).toContain("badge");

    const subs = await api(srv.base, `/api/forms/1/submissions?version=${seq2}`);
    const rows = (subs.body as any[])
      .filter((x) => x.version_seq === seq2)
      .sort((a, b) => a.id - b.id)
      .map((x) => x.values);
    const expected = csvExpect(codes, rows);
    const res = await api(srv.base, `/api/forms/1/export?version=${seq2}`, { raw: true });
    expect(res.status).toBe(200);
    expect(res.text).toBe(expected);

    // 还原草稿，避免影响后续文件（版本快照本身不回滚）
    await api(srv.base, "/api/forms/1/draft", { method: "PUT", body: { schema: cloneSchema(1) } });
  });

  it("e3 version=99 返回 404；不带 version 参数等价最新发布版", async () => {
    const nf = await api(srv.base, "/api/forms/1/export?version=99", { raw: true });
    expect(nf.status).toBe(404);
    const vers = await api(srv.base, "/api/forms/1/versions");
    expect(vers.status).toBe(200);
    const latest = Math.max(...(vers.body as any[]).map((v) => v.seq));
    const a = await api(srv.base, "/api/forms/1/export", { raw: true });
    const b = await api(srv.base, `/api/forms/1/export?version=${latest}`, { raw: true });
    expect(a.status).toBe(200);
    expect(a.text).toBe(b.text);
  });
});

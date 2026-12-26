/**
 * q 组：共用校验 5 例（契约 §3.3：pattern/长度、数值范围与整数、选项白名单、日期格式与范围、
 * 未知字段 422；并断言 shared 模块单测结果与 API 行为完全一致——前后端共用同一实现）。
 * 全部显式 version=1，避免受其它文件发布新版本的影响。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, def, resetDb, startServer, type ServerHandle } from "./harness.mts";
import { validate } from "../shared/validate";

let srv: ServerHandle;
beforeAll(async () => {
  resetDb();
  srv = await startServer();
});
afterAll(async () => {
  await srv.close();
});

function f5(over: Record<string, unknown>) {
  return {
    invoice_no: "INV-XY99Z0",
    amount: 100,
    expense_date: "2025-05-05",
    category: "meal",
    ...over,
  };
}
function f1(over: Record<string, unknown>) {
  return {
    name: "校验样本",
    department: "研发",
    probation_months: 3,
    entry_date: "2026-05-05",
    has_car: "no",
    ...over,
  };
}
function f3(over: Record<string, unknown>) {
  return {
    device_code: "DEV-7777",
    device_type: "pump",
    check_date: "2026-01-02",
    temp_reading: 21.5,
    abnormal: "no",
    ...over,
  };
}

describe("validation", () => {
  it("q1 文本 pattern 与 maxLength：错误键精确匹配", async () => {
    const payload = f5({ invoice_no: "inv-abc1", note: "n".repeat(301) });
    const post = await api(srv.base, "/api/forms/5/submissions", { method: "POST", body: { version: 1, values: payload } });
    expect(post.status).toBe(422);
    expect(Object.keys(post.body.errors ?? {}).sort()).toEqual(["invoice_no", "note"]);
  });

  it("q2 number 范围/整数/类型：越界、小数、字符串三种违约各自 422", async () => {
    const tooBig = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ probation_months: 15 }) },
    });
    expect(tooBig.status).toBe(422);
    expect(tooBig.body.errors?.probation_months).toBeTruthy();

    const tempOut = await api(srv.base, "/api/forms/3/submissions", {
      method: "POST",
      body: { version: 1, values: f3({ temp_reading: 999 }) },
    });
    expect(tempOut.status).toBe(422);
    expect(tempOut.body.errors?.temp_reading).toBeTruthy();

    const notNum = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ probation_months: "abc" }) },
    });
    expect(notNum.status).toBe(422);
    expect(notNum.body.errors?.probation_months).toBeTruthy();
  });

  it("q3 选项白名单：select/radio 非法值与 checkbox 超集各自 422", async () => {
    const dept = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ department: "市场" }) },
    });
    expect(dept.status).toBe(422);
    expect(dept.body.errors?.department).toBeTruthy();

    const score = await api(srv.base, "/api/forms/4/submissions", {
      method: "POST",
      body: { version: 1, values: { score: "6" } },
    });
    expect(score.status).toBe(422);
    expect(score.body.errors?.score).toBeTruthy();

    const skills = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ skills: ["fly"] }) },
    });
    expect(skills.status).toBe(422);
    expect(skills.body.errors?.skills).toBeTruthy();
  });

  it("q4 date 格式与范围：错误分隔符与越界日期 422", async () => {
    const badFmt = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ entry_date: "2026/05/05" }) },
    });
    expect(badFmt.status).toBe(422);
    expect(badFmt.body.errors?.entry_date).toBeTruthy();

    const outRange = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ entry_date: "2020-05-01" }) },
    });
    expect(outRange.status).toBe(422);
    expect(outRange.body.errors?.entry_date).toBeTruthy();
  });

  it("q5 未知字段 422；shared/validate 与 API 错误键完全一致（共用实现）", async () => {
    const zz = await api(srv.base, "/api/forms/1/submissions", {
      method: "POST",
      body: { version: 1, values: f1({ zz: "1" }) },
    });
    expect(zz.status).toBe(422);
    expect(zz.body.errors?.zz).toBeTruthy();

    const payload = f5({ invoice_no: "inv-lower", amount: -5 });
    const unit = validate(def(5).schema, payload);
    const http = await api(srv.base, "/api/forms/5/submissions", { method: "POST", body: { version: 1, values: payload } });
    expect(http.status).toBe(422);
    expect(unit.ok).toBe(false);
    expect(Object.keys(unit.errors).sort()).toEqual(Object.keys(http.body.errors ?? {}).sort());
  });
});

/**
 * @vitest-environment jsdom
 * f 组：前端交互 3 例（预览条件显隐 / 填写校验与成功回显 / 构建器芯片与规则行）。
 * 直接渲染 web/src 组件；f2 用桩 api 与无规则 fixture，任何分支都应当通过（钉桩防改坏）。
 */
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { cloneSchema } from "./harness.mts";
import { Preview } from "../web/src/pages/Preview";
import { Fill } from "../web/src/pages/Fill";
import { FormAdmin } from "../web/src/pages/FormAdmin";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function render(el: any) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(el));
}
function unmount() {
  act(() => root.unmount());
  host.remove();
}
afterEach(unmount);

function setNativeValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("frontend", () => {
  it("f1 预览按 visibleWhen 显隐：has_car 切换即隐藏/显示 car_plate", async () => {
    render(<Preview schema={cloneSchema(1)} />);
    // 未选是否有车：car_plate 应隐藏
    expect(host.querySelector('[data-testid="field-car_plate"]')).toBeNull();
    const yes = host.querySelector<HTMLInputElement>('input[name="has_car"][value="yes"]')!;
    act(() => yes.click());
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    expect(host.querySelector('[data-testid="field-car_plate"]')).not.toBeNull();
    const no = host.querySelector<HTMLInputElement>('input[name="has_car"][value="no"]')!;
    act(() => no.click());
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    expect(host.querySelector('[data-testid="field-car_plate"]')).toBeNull();
  });

  it("f2 填写页：必填空提交回显错误，填齐后成功并回显提交号", async () => {
    const schema = {
      fields: [
        { code: "name", label: "姓名", type: "text" as const, required: true },
        { code: "note", label: "备注", type: "textarea" as const },
      ],
    };
    let submitted: Record<string, unknown> | null = null;
    render(
      <Fill
        schema={schema}
        api={{
          submit: async (values) => {
            submitted = values;
            return { status: 201, body: { id: 999 } };
          },
        }}
      />,
    );
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="fill-submit"]')!.click());
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    const err = host.querySelector<HTMLElement>('[data-testid="error-name"]');
    expect(err).not.toBeNull();
    expect(err!.textContent).toContain("必填");
    expect(submitted).toBeNull();

    const name = host.querySelector<HTMLInputElement>('input[name="name"]')!;
    act(() => setNativeValue(name, "王小明"));
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="fill-submit"]')!.click());
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    const ok = host.querySelector<HTMLElement>('[data-testid="submit-ok"]');
    expect(ok).not.toBeNull();
    expect(ok!.textContent).toContain("999");
    expect((submitted as any).name).toBe("王小明");
  });

  it("f3 构建器：7 类字段芯片齐全，含规则字段渲染规则行", () => {
    render(<FormAdmin schema={cloneSchema(1)} />);
    for (const t of ["text", "textarea", "number", "select", "radio", "checkbox", "date"]) {
      expect(host.querySelector(`[data-testid="type-chip-${t}"]`)).not.toBeNull();
    }
    const rule = host.querySelector<HTMLElement>('[data-testid="rule-car_plate"]');
    expect(rule).not.toBeNull();
    expect(rule!.textContent).toContain("has_car");
  });
});

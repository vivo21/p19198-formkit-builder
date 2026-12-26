import { useState } from "react";
import type { FormSchema, Values } from "../../../shared/validate";
import { FieldControl } from "./FieldControl";

/**
 * 表单预览：按当前输入值重算字段可见性。
 * 初始实现没有应用 visibleWhen 规则（所有字段恒显示）。
 */
export function Preview({ schema }: { schema: FormSchema }) {
  const [values, setValues] = useState<Values>({});
  const onChange = (code: string, value: unknown) => setValues((prev) => ({ ...prev, [code]: value }));
  return (
    <div data-testid="preview">
      {schema.fields.map((f) => (
        <FieldControl key={f.code} field={f} values={values} onChange={onChange} />
      ))}
    </div>
  );
}

import { useState } from "react";
import { visibleFields, type FormSchema, type Values } from "../../../shared/validate";
import { FieldControl } from "./FieldControl";

/**
 * 表单预览：按当前输入值重算字段可见性（TASK.md §3.3）。
 * 规则引用的字段取实时输入值，切换驱动字段即增即隐。
 */
export function Preview({ schema }: { schema: FormSchema }) {
  const [values, setValues] = useState<Values>({});
  const onChange = (code: string, value: unknown) => setValues((prev) => ({ ...prev, [code]: value }));
  return (
    <div data-testid="preview">
      {visibleFields(schema, values).map((f) => (
        <FieldControl key={f.code} field={f} values={values} onChange={onChange} />
      ))}
    </div>
  );
}

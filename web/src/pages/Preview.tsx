import { useMemo, useState } from "react";
import { visibleFields, type FormSchema, type Values } from "../../../shared/validate";
import { FieldControl } from "./FieldControl";

/**
 * 表单预览（alt 参考解）：可见字段列表用 useMemo 缓存，
 * 仅在 schema 或输入值变化时重算 visibleWhen（TASK.md §3.3）。
 */
export function Preview({ schema }: { schema: FormSchema }) {
  const [values, setValues] = useState<Values>({});
  const shown = useMemo(() => visibleFields(schema, values), [schema, values]);
  const onChange = (code: string, value: unknown) =>
    setValues((prev) => {
      const next = { ...prev };
      next[code] = value;
      return next;
    });
  return (
    <div data-testid="preview">
      {shown.map((f) => (
        <FieldControl key={f.code} field={f} values={values} onChange={onChange} />
      ))}
    </div>
  );
}

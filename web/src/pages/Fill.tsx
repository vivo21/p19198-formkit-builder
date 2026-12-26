import { useMemo, useState } from "react";
import { stripHidden, validate, visibleFields, type FormSchema, type Values } from "../../../shared/validate";
import { FieldControl } from "./FieldControl";

export interface FillApi {
  submit(values: Values): Promise<{ status: number; body: { id?: number; errors?: Record<string, string> } }>;
}

/** 填写页（alt 参考解）：先本地共用校验，提交载荷按可见性剥离后调后端。 */
export function Fill({ schema, api }: { schema: FormSchema; api: FillApi }) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [okId, setOkId] = useState<number | null>(null);
  const shown = useMemo(() => visibleFields(schema, values), [schema, values]);
  const onChange = (code: string, value: unknown) =>
    setValues((prev) => {
      const next = { ...prev };
      next[code] = value;
      return next;
    });

  async function onSubmit() {
    const local = validate(schema, values);
    if (!local.ok) {
      setErrors(local.errors);
      return;
    }
    // 与服务端一致：隐藏字段值不进提交载荷（TASK.md §3.3）
    const res = await api.submit(stripHidden(schema, values));
    if (res.status === 201 && res.body.id != null) {
      setErrors({});
      setOkId(res.body.id);
    } else {
      setErrors(res.body.errors ?? {});
    }
  }

  return (
    <form
      data-testid="fill"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
    >
      {shown.map((f) => (
        <FieldControl key={f.code} field={f} values={values} onChange={onChange} error={errors[f.code]} />
      ))}
      <button type="submit" data-testid="fill-submit">
        提交
      </button>
      {okId != null && <div data-testid="submit-ok">提交成功 #{okId}</div>}
    </form>
  );
}

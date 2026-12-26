import type { Field, Values } from "../../../shared/validate";

/** 单个字段的输入控件。Preview 与 Fill 共用。 */
export function FieldControl({
  field,
  values,
  onChange,
  error,
}: {
  field: Field;
  values: Values;
  onChange: (code: string, value: unknown) => void;
  error?: string;
}) {
  const v = values[field.code];
  const set = (value: unknown) => onChange(field.code, value);
  return (
    <div data-testid={`field-${field.code}`} className="field">
      <label>
        {field.label}
        {field.required ? " *" : ""}
      </label>
      {field.type === "text" && <input name={field.code} value={(v as string) ?? ""} onChange={(e) => set(e.target.value)} />}
      {field.type === "textarea" && (
        <textarea name={field.code} value={(v as string) ?? ""} onChange={(e) => set(e.target.value)} />
      )}
      {field.type === "number" && (
        <input name={field.code} type="number" value={(v as number | string) ?? ""} onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))} />
      )}
      {field.type === "date" && <input name={field.code} type="date" value={(v as string) ?? ""} onChange={(e) => set(e.target.value)} />}
      {field.type === "select" && (
        <select name={field.code} value={(v as string) ?? ""} onChange={(e) => set(e.target.value || undefined)}>
          <option value="">请选择</option>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
      {field.type === "radio" && (
        <span>
          {(field.options ?? []).map((o) => (
            <label key={o}>
              <input type="radio" name={field.code} value={o} checked={v === o} onChange={() => set(o)} />
              {o}
            </label>
          ))}
        </span>
      )}
      {field.type === "checkbox" && (
        <span>
          {(field.options ?? []).map((o) => {
            const arr = Array.isArray(v) ? (v as string[]) : [];
            return (
              <label key={o}>
                <input
                  type="checkbox"
                  name={field.code}
                  checked={arr.includes(o)}
                  onChange={(e) => set(e.target.checked ? [...arr, o] : arr.filter((x) => x !== o))}
                />
                {o}
              </label>
            );
          })}
        </span>
      )}
      {error && <span data-testid={`error-${field.code}`} className="error">{error}</span>}
    </div>
  );
}

import type { FormSchema } from "../../../shared/validate";

const TYPE_LABELS: Record<string, string> = {
  text: "文本框",
  textarea: "多行文本",
  number: "数字",
  select: "下拉选择",
  radio: "单选",
  checkbox: "多选",
  date: "日期",
};

/** 构建器管理页：7 类字段芯片 + 字段清单 + 条件显隐规则行。 */
export function FormAdmin({ schema }: { schema: FormSchema }) {
  return (
    <div data-testid="admin">
      <div data-testid="type-chips">
        {Object.entries(TYPE_LABELS).map(([t, label]) => (
          <span key={t} data-testid={`type-chip-${t}`}>
            {label}
          </span>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            <th>字段</th>
            <th>标签</th>
            <th>类型</th>
            <th>必填</th>
            <th>规则</th>
          </tr>
        </thead>
        <tbody>
          {schema.fields.map((f) => (
            <tr key={f.code} data-testid={`row-${f.code}`}>
              <td>{f.code}</td>
              <td>{f.label}</td>
              <td>{f.type}</td>
              <td>{f.required ? "是" : "否"}</td>
              <td>
                {f.visibleWhen ? (
                  <span data-testid={`rule-${f.code}`}>
                    当 {f.visibleWhen.field} {f.visibleWhen.op === "eq" ? "=" : f.visibleWhen.op === "in" ? "属于" : "非空"}{" "}
                    {Array.isArray(f.visibleWhen.value) ? f.visibleWhen.value.join("/") : (f.visibleWhen.value ?? "")} 时显示
                  </span>
                ) : (
                  "-"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

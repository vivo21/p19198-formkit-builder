/**
 * 前后端共用的字段协议与校验（当前为初始实现）。
 * TASK.md §3 定义了完整规则：类型、必填、pattern/长度、数值范围/整数、
 * 选项白名单、日期格式与范围、visibleWhen 条件显隐（隐藏字段不校验也不保存）。
 */

export type FieldType = "text" | "textarea" | "number" | "select" | "radio" | "checkbox" | "date";

export interface VisibleWhen {
  field: string;
  op: "eq" | "notEmpty" | "in";
  value?: string | string[];
}

export interface Field {
  code: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  min?: number;
  max?: number;
  integer?: boolean;
  minDate?: string;
  maxDate?: string;
  visibleWhen?: VisibleWhen;
}

export interface FormSchema {
  fields: Field[];
}

export type Values = Record<string, unknown>;

export interface ValidationResult {
  ok: boolean;
  errors: Record<string, string>;
}

/** 按 visibleWhen 规则计算可见字段。初始实现：忽略规则，全部字段都可见。 */
export function visibleFields(schema: FormSchema, _values: Values): Field[] {
  return schema.fields;
}

/** 完整校验入口。初始实现：只检查必填。 */
export function validate(schema: FormSchema, values: Values): ValidationResult {
  const errors: Record<string, string> = {};
  for (const f of visibleFields(schema, values)) {
    const v = values[f.code];
    const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    if (f.required && empty) errors[f.code] = "必填";
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

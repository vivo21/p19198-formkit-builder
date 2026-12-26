/**
 * 前后端共用的字段协议与完整校验（TASK.md §3.3/§3.4 的唯一实现，服务端与浏览器同用）。
 * 规则：7 类字段；必填只在可见时生效；pattern/长度；数值范围与整数；
 * select/radio 选项白名单、checkbox 子集；日期格式与范围；未知字段逐个报键。
 */

export type FieldType = "text" | "textarea" | "number" | "select" | "radio" | "checkbox" | "date";

export const ALLOWED_TYPES: ReadonlySet<string> = new Set<FieldType>([
  "text",
  "textarea",
  "number",
  "select",
  "radio",
  "checkbox",
  "date",
]);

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

export function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}

function ruleHolds(rule: VisibleWhen, values: Values): boolean {
  const cur = values[rule.field];
  switch (rule.op) {
    case "eq":
      return cur === rule.value;
    case "notEmpty":
      return !isEmpty(cur);
    case "in":
      return Array.isArray(rule.value) && rule.value.includes(String(cur));
    default:
      return false;
  }
}

/** 按 visibleWhen 计算可见字段：规则引用的字段取当前提交值判断。 */
export function visibleFields(schema: FormSchema, values: Values): Field[] {
  return schema.fields.filter((f) => (f.visibleWhen ? ruleHolds(f.visibleWhen, values) : true));
}

/** 隐藏字段值既不校验也不保存：提交进入落库前先剥离。 */
export function stripHidden(schema: FormSchema, values: Values): Values {
  const keep = new Set(visibleFields(schema, values).map((f) => f.code));
  const out: Values = {};
  for (const [k, v] of Object.entries(values)) if (keep.has(k)) out[k] = v;
  return out;
}

function checkField(f: Field, v: unknown): string | null {
  switch (f.type) {
    case "number": {
      if (typeof v !== "number" || Number.isNaN(v)) return "必须是数字";
      if (f.integer && !Number.isInteger(v)) return "必须是整数";
      if (f.min !== undefined && v < f.min) return "小于最小值";
      if (f.max !== undefined && v > f.max) return "大于最大值";
      return null;
    }
    case "text":
    case "textarea": {
      if (typeof v !== "string") return "必须是文本";
      const len = [...v].length;
      if (f.minLength !== undefined && len < f.minLength) return "长度不足";
      if (f.maxLength !== undefined && len > f.maxLength) return "长度超限";
      if (f.pattern !== undefined && !new RegExp(f.pattern).test(v)) return "格式不正确";
      return null;
    }
    case "select":
    case "radio": {
      if (typeof v !== "string" || !(f.options ?? []).includes(v)) return "选项不合法";
      return null;
    }
    case "checkbox": {
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !(f.options ?? []).includes(x)))
        return "选项不合法";
      return null;
    }
    case "date": {
      if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))
        return "日期格式不正确";
      if (f.minDate !== undefined && v < f.minDate) return "早于最小日期";
      if (f.maxDate !== undefined && v > f.maxDate) return "晚于最大日期";
      return null;
    }
    default:
      return "未知字段类型";
  }
}

/** 完整校验入口（前后端共用；服务端以版本快照 schema 调用）。 */
export function validate(schema: FormSchema, values: Values): ValidationResult {
  const errors: Record<string, string> = {};
  const codes = new Set(schema.fields.map((f) => f.code));
  for (const k of Object.keys(values)) {
    if (!codes.has(k)) errors[k] = "未知字段";
  }
  for (const f of visibleFields(schema, values)) {
    const v = values[f.code];
    if (isEmpty(v)) {
      if (f.required) errors[f.code] = "必填";
      continue;
    }
    const msg = checkField(f, v);
    if (msg) errors[f.code] = msg;
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

/** 发布前 schema 自身合法性：类型白名单、code 唯一与标识符、pattern 可编译、规则引用存在。 */
export function validateSchemaForPublish(schema: FormSchema): ValidationResult {
  const errors: Record<string, string> = {};
  if (!Array.isArray(schema?.fields)) return { ok: false, errors: { fields: "fields 必须是数组" } };
  const codes = new Set<string>();
  schema.fields.forEach((f, i) => {
    if (typeof f.code !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]{0,30}$/.test(f.code)) {
      errors[`fields[${i}].code`] = "字段 code 非法";
    } else if (codes.has(f.code)) {
      errors[`fields[${i}].code`] = "字段 code 重复";
    } else {
      codes.add(f.code);
    }
    if (!ALLOWED_TYPES.has(f.type)) errors[`fields[${i}].type`] = "未知字段类型";
    if (f.pattern !== undefined) {
      try {
        new RegExp(f.pattern);
      } catch {
        errors[`fields[${i}].pattern`] = "正则无法编译";
      }
    }
    if ((f.type === "select" || f.type === "radio" || f.type === "checkbox") && !Array.isArray(f.options)) {
      errors[`fields[${i}].options`] = "选项字段必须有 options";
    }
    if (f.visibleWhen) {
      const r = f.visibleWhen;
      if (!codes.has(r.field) && !schema.fields.some((g) => g.code === r.field)) {
        errors[`fields[${i}].visibleWhen.field`] = "规则引用了不存在的字段";
      }
      if (!["eq", "notEmpty", "in"].includes(r.op)) errors[`fields[${i}].visibleWhen.op`] = "规则操作符非法";
      if (r.op === "in" && !Array.isArray(r.value)) errors[`fields[${i}].visibleWhen.value`] = "in 需要数组";
      if (r.op === "eq" && typeof r.value !== "string") errors[`fields[${i}].visibleWhen.value`] = "eq 需要字符串";
    }
  });
  return { ok: Object.keys(errors).length === 0, errors };
}

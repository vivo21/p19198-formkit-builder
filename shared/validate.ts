/**
 * 前后端共用字段协议与校验（alt 参考解）：与另一实现同契约、不同组织方式——
 * 规则判定用对象分发表、校验用闭包收集、发布校验用单遍扫描。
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
  if (v === undefined || v === null) return true;
  if (typeof v === "string") return v === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

const OPS: Record<VisibleWhen["op"], (rule: VisibleWhen, cur: unknown) => boolean> = {
  eq: (rule, cur) => cur === rule.value,
  notEmpty: (_rule, cur) => !isEmpty(cur),
  in: (rule, cur) => Array.isArray(rule.value) && rule.value.indexOf(String(cur)) >= 0,
};

/** 可见性：规则字段取当前值代入分发表判定。 */
export function visibleFields(schema: FormSchema, values: Values): Field[] {
  const visible: Field[] = [];
  for (const f of schema.fields) {
    if (!f.visibleWhen || OPS[f.visibleWhen.op](f.visibleWhen, values[f.visibleWhen.field])) {
      visible.push(f);
    }
  }
  return visible;
}

/** 落库前剥离隐藏字段：以可见字段列表为白名单复制。 */
export function stripHidden(schema: FormSchema, values: Values): Values {
  const out: Values = {};
  for (const f of visibleFields(schema, values)) {
    if (Object.prototype.hasOwnProperty.call(values, f.code)) out[f.code] = values[f.code];
  }
  return out;
}

function typeProblems(f: Field, v: unknown): string | null {
  if (f.type === "number") {
    if (typeof v !== "number" || v !== v) return "需要数字";
    if (f.integer === true && Math.floor(v) !== v) return "需要整数";
    if (typeof f.min === "number" && v < f.min) return "低于下限";
    if (typeof f.max === "number" && v > f.max) return "超过上限";
    return null;
  }
  if (f.type === "text" || f.type === "textarea") {
    if (typeof v !== "string") return "需要文本";
    const chars = Array.from(v).length;
    if (typeof f.minLength === "number" && chars < f.minLength) return "太短";
    if (typeof f.maxLength === "number" && chars > f.maxLength) return "太长";
    if (typeof f.pattern === "string" && !new RegExp(f.pattern).test(v)) return "模式不匹配";
    return null;
  }
  if (f.type === "date") {
    if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)))
      return "日期需为 YYYY-MM-DD";
    if (typeof f.minDate === "string" && v < f.minDate) return "早于最早日期";
    if (typeof f.maxDate === "string" && v > f.maxDate) return "晚于最晚日期";
    return null;
  }
  // select / radio / checkbox
  const allowed = f.options ?? [];
  if (f.type === "checkbox") {
    if (!Array.isArray(v)) return "需要选项数组";
    return v.every((x) => typeof x === "string" && allowed.includes(x)) ? null : "选项越界";
  }
  return typeof v === "string" && allowed.includes(v) ? null : "选项不合法";
}

/** 完整校验：未知字段逐个报键；可见字段先必填后类型。 */
export function validate(schema: FormSchema, values: Values): ValidationResult {
  const errors: Record<string, string> = {};
  const known = new Set(schema.fields.map((f) => f.code));
  Object.keys(values).forEach((k) => {
    if (!known.has(k)) errors[k] = "字段不存在";
  });
  visibleFields(schema, values).forEach((f) => {
    const v = values[f.code];
    if (isEmpty(v)) {
      if (f.required === true) errors[f.code] = "必填（不能为空）";
      return;
    }
    const msg = typeProblems(f, v);
    if (msg !== null) errors[f.code] = msg;
  });
  return { ok: Object.keys(errors).length === 0, errors };
}

const CODE_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,30}$/;
const OPS_LIST = ["eq", "notEmpty", "in"];

/** 发布前 schema 合法性：单遍扫描，code/类型/options/pattern/规则逐项把关。 */
export function validateSchemaForPublish(schema: FormSchema): ValidationResult {
  const errors: Record<string, string> = {};
  if (!schema || !Array.isArray(schema.fields)) {
    return { ok: false, errors: { fields: "fields 需为数组" } };
  }
  const allCodes = new Set(schema.fields.map((f) => f?.code));
  const seen = new Set<string>();
  schema.fields.forEach((f, i) => {
    const at = `fields[${i}]`;
    if (typeof f?.code !== "string" || !CODE_RE.test(f.code)) {
      errors[`${at}.code`] = "code 需为字母开头的标识符";
    } else if (seen.has(f.code)) {
      errors[`${at}.code`] = "code 重复";
    }
    seen.add(f.code);
    if (!ALLOWED_TYPES.has(f.type)) errors[`${at}.type`] = "类型不在白名单";
    if (typeof f.pattern === "string") {
      let compiles = true;
      try {
        new RegExp(f.pattern);
      } catch {
        compiles = false;
      }
      if (!compiles) errors[`${at}.pattern`] = "pattern 无法编译";
    }
    if (["select", "radio", "checkbox"].includes(f.type) && !Array.isArray(f.options)) {
      errors[`${at}.options`] = "缺少 options 数组";
    }
    const rule = f.visibleWhen;
    if (rule) {
      if (!allCodes.has(rule.field)) errors[`${at}.visibleWhen.field`] = "规则引用未知字段";
      if (!OPS_LIST.includes(rule.op)) errors[`${at}.visibleWhen.op`] = "未知操作符";
      if (rule.op === "in" && !Array.isArray(rule.value))
        errors[`${at}.visibleWhen.value`] = "in 的 value 需为数组";
      if (rule.op === "eq" && typeof rule.value !== "string")
        errors[`${at}.visibleWhen.value`] = "eq 的 value 需为字符串";
    }
  });
  return { ok: Object.keys(errors).length === 0, errors };
}

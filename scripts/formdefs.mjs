/**
 * 五张合成表单的 schema 定义（SEED=20261225 的确定性数据由 seed.mjs 消费）。
 * 字段协议见 TASK.md §3：7 类字段 + visibleWhen 条件显隐 + 校验参数。
 */
export const SEED = 20261225;

export const FIELD_TYPES = ["text", "textarea", "number", "select", "radio", "checkbox", "date"];

export const FORM_DEFS = [
  {
    id: 1,
    title: "入职登记表",
    schema: {
      fields: [
        { code: "name", label: "姓名", type: "text", required: true, pattern: "^[\\u4e00-\\u9fa5A-Za-z]{2,20}$" },
        { code: "department", label: "部门", type: "select", required: true, options: ["销售", "运营", "研发", "设计"] },
        { code: "probation_months", label: "试用期月数", type: "number", required: true, integer: true, min: 0, max: 12 },
        { code: "entry_date", label: "入职日期", type: "date", required: true, minDate: "2024-01-01", maxDate: "2026-12-31" },
        { code: "has_car", label: "是否有车", type: "radio", required: true, options: ["yes", "no"] },
        { code: "car_plate", label: "车牌号", type: "text", required: true, pattern: "^[\\u4e00-\\u9fa5][A-Z][A-Z0-9]{5,6}$", visibleWhen: { field: "has_car", op: "eq", value: "yes" } },
        { code: "skills", label: "技能", type: "checkbox", options: ["excel", "driving", "coding", "writing"] },
        { code: "remark", label: "备注", type: "textarea", maxLength: 200 },
      ],
    },
  },
  {
    id: 2,
    title: "活动报名表",
    schema: {
      fields: [
        { code: "name", label: "姓名", type: "text", required: true, maxLength: 30 },
        { code: "phone", label: "手机号", type: "text", required: true, pattern: "^1[0-9]{10}$" },
        { code: "ticket_count", label: "票数", type: "number", required: true, integer: true, min: 1, max: 4 },
        { code: "session", label: "场次", type: "select", required: true, options: ["morning", "afternoon", "full"] },
        { code: "seat_pref", label: "座位偏好", type: "radio", required: true, options: ["window", "aisle"], visibleWhen: { field: "ticket_count", op: "notEmpty" } },
        { code: "extras", label: "附加项", type: "checkbox", options: ["lunch", "coach", "swag"] },
      ],
    },
  },
  {
    id: 3,
    title: "设备巡检表",
    schema: {
      fields: [
        { code: "device_code", label: "设备编号", type: "text", required: true, pattern: "^DEV-[0-9]{4}$" },
        { code: "device_type", label: "设备类型", type: "select", required: true, options: ["pump", "motor", "valve"] },
        { code: "check_date", label: "巡检日期", type: "date", required: true, minDate: "2025-01-01", maxDate: "2026-12-31" },
        { code: "temp_reading", label: "温度读数", type: "number", required: true, min: -20, max: 80 },
        { code: "abnormal", label: "是否异常", type: "radio", required: true, options: ["yes", "no"] },
        { code: "desc", label: "异常描述", type: "textarea", required: true, minLength: 5, maxLength: 500, visibleWhen: { field: "abnormal", op: "eq", value: "yes" } },
      ],
    },
  },
  {
    id: 4,
    title: "客户满意度问卷",
    schema: {
      fields: [
        { code: "score", label: "评分", type: "radio", required: true, options: ["1", "2", "3", "4", "5"] },
        { code: "comment", label: "意见", type: "textarea", required: true, minLength: 10, maxLength: 500, visibleWhen: { field: "score", op: "in", value: ["1", "2"] } },
        { code: "revisit_phone", label: "回访电话", type: "text", pattern: "^1[0-9]{10}$", visibleWhen: { field: "score", op: "in", value: ["1", "2"] } },
        { code: "channels", label: "渠道", type: "checkbox", options: ["sms", "phone", "onsite"] },
      ],
    },
  },
  {
    id: 5,
    title: "报销单",
    schema: {
      fields: [
        { code: "invoice_no", label: "发票号", type: "text", required: true, pattern: "^INV-[A-Z0-9]{6}$" },
        { code: "amount", label: "金额", type: "number", required: true, min: 0.01, max: 100000 },
        { code: "expense_date", label: "消费日期", type: "date", required: true, minDate: "2024-01-01", maxDate: "2026-12-31" },
        { code: "category", label: "类别", type: "select", required: true, options: ["transport", "meal", "lodging", "travel", "other"] },
        { code: "bank_card", label: "银行卡号", type: "text", required: true, pattern: "^[0-9]{16}$", visibleWhen: { field: "category", op: "eq", value: "travel" } },
        { code: "note", label: "备注", type: "textarea", maxLength: 300 },
      ],
    },
  },
];

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

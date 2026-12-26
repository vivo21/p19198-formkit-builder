/**
 * 确定性生成 120 条/表单的合法提交值（SEED=20261225）。
 * 「合法」按 TASK §3 字段协议的完整规则衡量，因此对基线（仅必填）与参考解（全规则）都成立。
 * 特意混入：含逗号/双引号/换行的文本（CSV 判分用）、has_car=no 仍带 car_plate 的历史行（旧数据回显用）。
 */
import { FORM_DEFS, mulberry32, SEED } from "./formdefs.mjs";

const NASTY = [
  '普通备注',
  '备注,含逗号',
  '备注含"双引号"',
  '第一行\n第二行',
  '逗号,引号"与\n换行混合',
  "中文、顿号，与「引号」",
];

function pick(rnd, arr) {
  return arr[Math.floor(rnd() * arr.length) % arr.length];
}

function dateBetween(rnd, minDate, maxDate) {
  const a = Date.parse(minDate + "T00:00:00Z");
  const b = Date.parse(maxDate + "T00:00:00Z");
  const t = a + Math.floor(rnd() * (b - a));
  return new Date(t).toISOString().slice(0, 10);
}

export function genFormValues(def, rnd) {
  const byCode = Object.fromEntries(def.schema.fields.map((f) => [f.code, f]));
  const rows = [];
  for (let i = 0; i < 120; i++) {
    const v = {};
    if (def.id === 1) {
      v.name = "员工" + i;
      v.department = pick(rnd, ["销售", "运营", "研发", "设计"]);
      v.probation_months = Math.floor(rnd() * 7);
      v.entry_date = dateBetween(rnd, "2024-01-01", "2026-12-31");
      v.has_car = rnd() < 0.4 ? "yes" : "no";
      if (v.has_car === "yes") v.car_plate = "京A" + String(10000 + i).slice(0, 5);
      else if (rnd() < 0.35) v.car_plate = "沪B" + String(20000 + i).slice(0, 5); // 历史遗留：规则隐藏仍存值
      v.skills = pick(rnd, [[], ["excel"], ["driving", "coding"], ["excel", "writing"], ["coding"]]);
      if (rnd() < 0.5) v.remark = pick(rnd, NASTY);
    } else if (def.id === 2) {
      v.name = "报名者" + i;
      v.phone = "1380000" + String(1000 + i);
      v.ticket_count = 1 + Math.floor(rnd() * 4);
      v.session = pick(rnd, ["morning", "afternoon", "full"]);
      v.seat_pref = pick(rnd, ["window", "aisle"]);
      v.extras = pick(rnd, [[], ["lunch"], ["coach", "swag"], ["swag"]]);
    } else if (def.id === 3) {
      v.device_code = "DEV-" + String(1000 + i);
      v.device_type = pick(rnd, ["pump", "motor", "valve"]);
      v.check_date = dateBetween(rnd, "2025-01-01", "2026-12-31");
      v.temp_reading = Math.round((-20 + rnd() * 100) * 10) / 10;
      v.abnormal = rnd() < 0.3 ? "yes" : "no";
      if (v.abnormal === "yes") v.desc = rnd() < 0.3 ? "轻微渗油," + pick(rnd, NASTY) : "运行温度偏高，已记录跟进";
    } else if (def.id === 4) {
      v.score = pick(rnd, ["1", "2", "3", "4", "5"]);
      if (v.score === "1" || v.score === "2") {
        v.comment = "体验不佳：" + pick(rnd, NASTY);
        v.revisit_phone = "1390000" + String(1000 + i);
      }
      v.channels = pick(rnd, [["sms"], ["phone"], ["onsite"], []]);
    } else if (def.id === 5) {
      v.invoice_no = "INV-" + ("A" + (i % 26)).padEnd(2, "B") + String(100000 + i).slice(-4);
      v.amount = Math.round(rnd() * 9000000) / 100 + 0.01;
      v.expense_date = dateBetween(rnd, "2024-01-01", "2026-12-31");
      v.category = pick(rnd, ["transport", "meal", "lodging", "travel", "other"]);
      if (v.category === "travel") v.bank_card = "6222" + String(100000000000 + i).slice(-12);
      if (rnd() < 0.4) v.note = pick(rnd, NASTY);
    }
    void byCode;
    rows.push(v);
  }
  return rows;
}

export function allValuesByForm() {
  const rnd = mulberry32(SEED);
  const out = [];
  for (const def of FORM_DEFS) out.push({ def, rows: genFormValues(def, rnd) });
  return out;
}

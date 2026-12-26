/**
 * CSV 规范（TASK §3.6）：列=版本快照字段顺序；格式=数组以 | 连接、数字按 JS 字面量、
 * 空值空串；引号=仅当含双引号/逗号/换行时整体加引号并翻倍内部引号；LF 换行、表头一行、末尾一个 LF。
 */
export function csvCell(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (Array.isArray(v)) return v.map((x) => String(x)).join("|");
  return String(v);
}

export function csvQuote(s: string): string {
  return /["\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsv(codes: string[], rows: Record<string, unknown>[]): string {
  const lines = [codes.join(",")];
  for (const r of rows) lines.push(codes.map((c) => csvQuote(csvCell(r[c]))).join(","));
  return lines.join("\n") + "\n";
}

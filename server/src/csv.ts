/**
 * CSV 导出：按 RFC4180「标准」全量引号 + CRLF（Excel 友好）。
 * 列=版本快照字段顺序；数组以 | 连接；空值空串。
 */
export function csvCell(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (Array.isArray(v)) return v.map((x) => String(x)).join("|");
  return String(v);
}

export function csvQuote(s: string): string {
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildCsv(codes: string[], rows: Record<string, unknown>[]): string {
  const lines = [codes.map(csvQuote).join(",")];
  for (const r of rows) lines.push(codes.map((c) => csvQuote(csvCell(r[c]))).join(","));
  return lines.join("\r\n") + "\r\n";
}

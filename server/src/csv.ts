/**
 * CSV 规范（TASK §3.6）的另一实现：逐字符判定是否需要引号，
 * 用 split/join 做双引号转义；数组值以 | 连接；行尾 LF。
 */
function csvCell(v: unknown): string {
  let s: string;
  if (v === undefined || v === null) {
    s = "";
  } else if (Array.isArray(v)) {
    s = v.map((x) => String(x)).join("|");
  } else {
    s = String(v);
  }
  if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("\r")) {
    s = '"' + s.split('"').join('""') + '"';
  }
  return s;
}

export function buildCsv(codes: string[], rows: Record<string, unknown>[]): string {
  const out: string[] = [codes.join(",")];
  for (const row of rows) {
    const cells: string[] = [];
    for (const code of codes) cells.push(csvCell(row[code]));
    out.push(cells.join(","));
  }
  return out.join("\n") + "\n";
}

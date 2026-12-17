/** Small helpers shared by the atlas scripts. The slug rule must match src/lib/cardiosense/findings/slug.ts
 * (a test checks that both give the same slugs). */

/** RFC 4180 CSV (quoted fields, doubled quotes, newlines inside quotes) into objects keyed by the header row. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, k) => [h, r[k] ?? ""])));
}

/** PTB-XL's scp_codes column is a Python dict literal: {'NORM': 100.0, 'SR': 0.0}. */
export function parseScpCodes(s) {
  const out = {};
  for (const m of s.matchAll(/'([^']+)'\s*:\s*([-\d.]+)/g)) out[m[1]] = Number(m[2]);
  return out;
}

/** URL-safe slug for a statement code: lower case, "/" and "(" become "-", other symbols dropped. */
export function slugFor(code) {
  return code.toLowerCase().replace(/[/(]/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

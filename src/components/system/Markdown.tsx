/**
 * A small Markdown renderer for the model cards the API serves: headings, paragraphs, lists, tables, code blocks,
 * **bold**, *italic* and `code`. It builds React elements (never raw HTML), so nothing in a card can run as code.
 */
import { Fragment } from "react";

type Block =
  | { t: "h"; level: number; text: string }
  | { t: "p"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "code"; text: string };

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++;
      out.push({ t: "code", text: body.join("\n") });
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { out.push({ t: "h", level: h[1].length, text: h[2] }); i++; continue; }
    if (line.trim().startsWith("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      out.push({ t: "table", head, rows });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s*[-*]\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        else items[items.length - 1] += " " + lines[i].trim();
        i++;
      }
      out.push({ t: "ul", items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*[-*]\s+|\s*\|)/.test(lines[i])) para.push(lines[i++].trim());
    if (para.length) out.push({ t: "p", text: para.join(" ") });
    else i++;
  }
  return out;
}

/** **bold**, *italic*, `code` inside a line. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") ? <strong key={i} className="font-semibold text-text">{p.slice(2, -2)}</strong>
        : p.startsWith("`") ? <code key={i} className="rounded bg-surface-3 px-1 py-0.5 font-mono text-[0.85em]">{p.slice(1, -1)}</code>
        : p.startsWith("*") && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em>
        : <Fragment key={i}>{p}</Fragment>,
      )}
    </>
  );
}

export function Markdown({ source, skipTitle }: { source: string; skipTitle?: boolean }) {
  const blocks = parseMarkdown(source).filter((b, i) => !(skipTitle && i === 0 && b.t === "h" && b.level === 1));
  return (
    <div className="space-y-4 text-sm leading-relaxed text-text-muted">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "h": {
            const cls = b.level <= 2 ? "pt-2 font-display text-lg font-semibold text-text" : "font-display font-semibold text-text";
            return b.level <= 2 ? <h3 key={i} className={cls}><Inline text={b.text} /></h3> : <h4 key={i} className={cls}><Inline text={b.text} /></h4>;
          }
          case "p":
            return <p key={i}><Inline text={b.text} /></p>;
          case "ul":
            return <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}</ul>;
          case "code":
            return <pre key={i} className="overflow-x-auto rounded-xl bg-surface-2 p-4 font-mono text-xs text-text" tabIndex={0}>{b.text}</pre>;
          case "table":
            return (
              <div key={i} className="overflow-x-auto rounded-xl border border-border" tabIndex={0}>
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-surface-2 text-text">
                    <tr>{b.head.map((c, j) => <th key={j} scope="col" className="px-3 py-2 font-semibold"><Inline text={c} /></th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {b.rows.map((r, j) => (
                      <tr key={j}>{r.map((c, k) => <td key={k} className="px-3 py-2 align-top"><Inline text={c} /></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}

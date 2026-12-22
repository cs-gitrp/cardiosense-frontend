"use client";
/** Every file CardioSense opens, and what each was really tried on. "Opens a format" is easy to say; this says how we know. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";

interface Format { source: string; name: string; extensions: string[]; group: "general" | "watch" | "hospital" | string; how: string; checked_on: { kind: string; detail: string }; limits?: string[] }
const HOW: Record<string, [string, number]> = {
  public_records: ["Thousands of public recordings", 4], vendor_files: ["Files from real machines", 3], standard_example: ["The standard’s own example", 2], own_files: ["Files we made ourselves", 1],
};

export function Formats() {
  const [list, setList] = useState<Format[] | null>(null), [privacy, setPrivacy] = useState("");
  useEffect(() => {
    const c = new AbortController();
    // an extra: without it the uploader still says which files it takes
    fetch(`${API_URL}/v1/ecg/formats`, { signal: c.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (Array.isArray(d?.formats)) { setList(d.formats); setPrivacy(d.privacy ?? ""); } }).catch(() => {});
    return () => c.abort();
  }, []);
  if (!list?.length) return null;
  const rows = [...list].sort((a, b) => (HOW[b.checked_on.kind]?.[1] ?? 0) - (HOW[a.checked_on.kind]?.[1] ?? 0));
  return (
    <section className="fm" aria-labelledby="fm-h">
      <div className="rd-demos-head">
        <h2 id="fm-h" className="display-m">Which files, and how we know</h2>
        <p>The fuller the mark, the closer to the real thing we have tried it on. {privacy}</p>
      </div>
      <ul>
        {rows.map((f) => {
          const [word, n] = HOW[f.checked_on.kind] ?? [f.checked_on.kind.replace(/_/g, " "), 1];
          return (
            <li key={f.source}>
              <details>
                <summary><b>{f.name}</b><span className="fm-ext">{f.extensions.join("  ")}</span><span className="fm-how"><i aria-hidden>{[1, 2, 3, 4].map((k) => <u key={k} data-on={k <= n || undefined} />)}</i>{word}</span></summary>
                <div><p>{f.how}</p><p>Tried on: {f.checked_on.detail}</p>{f.limits?.map((l) => <p key={l}>{l}</p>)}</div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

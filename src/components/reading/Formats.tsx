"use client";
/** Every file CardioSense opens, and what each was really tried on. "Opens a format" is easy to say; this says how we know. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";

interface Format { source: string; name: string; extensions: string[]; group: "general" | "watch" | "hospital" | string; how: string; checked_on: { kind: string; detail: string }; limits?: string[] }
const HOW: Record<string, [string, number]> = {
  public_records: ["Thousands of public recordings", 4], vendor_files: ["Files from real machines", 3], standard_example: ["The standard’s own example", 2], own_files: ["Files we made ourselves", 1],
};

/** The formats list, fetched once per page load and shared (the reading's recording panel and the upload page). */
let formats: Promise<{ formats: Format[]; privacy: string } | null> | null = null;
export function loadFormats() {
  formats ??= fetch(`${API_URL}/v1/ecg/formats`).then((r) => (r.ok ? r.json() : null)).then((d) => (Array.isArray(d?.formats) ? d : null)).catch(() => null);
  return formats;
}

/** How well the reader of this recording's own file format was tested, said on the reading itself; nothing when the
 *  format was tried on thousands of public recordings, or the list could not be fetched. */
export function TriedOn({ source }: { source: string | null | undefined }) {
  const [f, setF] = useState<Format | null>(null);
  useEffect(() => {
    let on = true;
    if (source) void loadFormats().then((d) => { if (on) setF(d?.formats.find((x) => x.source === source) ?? null); });
    return () => { on = false; };
  }, [source]);
  if (!f || f.checked_on.kind === "public_records") return null;
  const [word] = HOW[f.checked_on.kind] ?? [f.checked_on.kind.replace(/_/g, " ")];
  return (
    <div className="mt-3 rounded-sm border border-line bg-surface-2 px-3 py-2 text-xs text-ink-2" data-testid="tried-on">
      <p><b className="text-ink">How well this file type is tested:</b> {word.toLowerCase()}. {f.checked_on.detail}</p>
      {f.limits?.map((l) => <p key={l} className="mt-1">{l}</p>)}
    </div>
  );
}

export function Formats() {
  const [list, setList] = useState<Format[] | null>(null), [privacy, setPrivacy] = useState("");
  useEffect(() => {
    const c = new AbortController();
    // an extra: without it the uploader still says which files it takes
    let on = true;
    void loadFormats().then((d) => { if (on && d) { setList(d.formats); setPrivacy(d.privacy ?? ""); } });
    return () => { on = false; c.abort(); };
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

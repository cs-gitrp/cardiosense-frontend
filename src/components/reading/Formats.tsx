"use client";
/** Every file CardioSense opens, how to export it and what it leaves out. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";

interface Format { source: string; name: string; extensions: string[]; group: "general" | "watch" | "hospital" | string; how: string; checked_on: { kind: string; detail: string }; limits?: string[] }
const GROUPS: [string, string][] = [["watch", "From a watch"], ["hospital", "From a hospital or clinic"], ["general", "From a research set or your own code"]];

/** The formats list, fetched once per page load and shared (the reading's recording panel and the upload page). */
let formats: Promise<{ formats: Format[]; privacy: string } | null> | null = null;
export function loadFormats() {
  formats ??= fetch(`${API_URL}/v1/ecg/formats`).then((r) => (r.ok ? r.json() : null)).then((d) => (Array.isArray(d?.formats) ? d : null)).catch(() => null);
  return formats;
}

/** For a file type read from few examples (checked_on), the one check anyone can make: does the heart rate agree with the
 *  machine's own? A file misread (wrong scale, wrong lead order) usually shows there first. Nothing when the format was
 *  read on thousands of public recordings, or the list could not be fetched. */
export function CheckFile({ source }: { source: string | null | undefined }) {
  const [f, setF] = useState<Format | null>(null);
  useEffect(() => {
    let on = true;
    if (source) void loadFormats().then((d) => { if (on) setF(d?.formats.find((x) => x.source === source) ?? null); });
    return () => { on = false; };
  }, [source]);
  if (!f || f.checked_on.kind === "public_records") return null;
  return (
    <div className="mt-3 rounded-sm border border-line bg-surface-2 px-3 py-2 text-xs text-ink-2" data-testid="check-file">
      <p><b className="text-ink">Check it opened right.</b> The heart rate here should match the one your {f.group === "watch" ? "watch" : "machine"} gave. If it doesn&rsquo;t, don&rsquo;t use this reading.</p>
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
  const known = GROUPS.map(([g]) => g), rest = list.filter((f) => !known.includes(f.group));
  const groups = [...GROUPS.map(([g, name]) => [name, list.filter((f) => f.group === g)] as const), ["Other files", rest] as const].filter(([, fs]) => fs.length);
  return (
    <section className="fm" aria-labelledby="fm-h">
      <div className="rd-demos-head">
        <h2 id="fm-h" className="display-m">Every file it opens</h2>
        <p>{privacy}</p>
      </div>
      {groups.map(([name, files]) => (
        <div key={name} className="fm-group">
          <h3>{name}</h3>
          <ul>
            {files.map((f) => (
              <li key={f.source}>
                <details>
                  <summary><b>{f.name}</b><span className="fm-ext">{f.extensions.join("  ")}</span></summary>
                  <div><p>{f.how}</p>{f.limits?.map((l) => <p key={l}>{l}</p>)}</div>
                </details>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

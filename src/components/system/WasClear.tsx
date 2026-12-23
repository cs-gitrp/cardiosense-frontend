"use client";
/** "Was this clear?" at the end of a page: one anonymous yes or no (POST /v1/clear, the page's path and the answer,
 *  nothing else). Counts are shown only after answering, so they don't sway the answer. One browser answers once
 *  (a localStorage note: a courtesy, not a guarantee, and the counts say they are rough). When the server keeps no
 *  counts, the page says so rather than pretending the answer was kept. */
import "./wasclear.css";
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";

type Counts = { yes: number; no: number; since?: string; counts_are?: string; caveat?: string };
type State = { k: "ask" } | { k: "sending"; clear: boolean } | { k: "done"; clear: boolean; counts: Counts | null } | { k: "off"; clear: boolean } | { k: "failed"; clear: boolean };
const KEY = (page: string) => `cs-clear:${page}`;

export function WasClear({ page, what = "page" }: { page: string; what?: string }) {
  const [s, setS] = useState<State>({ k: "ask" });
  useEffect(() => {
    let before: string | null = null;
    try { before = localStorage.getItem(KEY(page)); } catch { /* private mode */ }
    if (before === "yes" || before === "no") { const clear = before === "yes"; setS({ k: "done", clear, counts: null }); void counts(page).then((c) => setS({ k: "done", clear, counts: c })); }
  }, [page]);

  const answer = async (clear: boolean) => {
    setS({ k: "sending", clear });
    try {
      const r = await fetch(`${API_URL}/v1/clear`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page, clear }) });
      if (r.status === 404 || r.status === 503 || r.status === 501) return setS({ k: "off", clear });
      if (!r.ok) return setS({ k: "failed", clear });
      try { localStorage.setItem(KEY(page), clear ? "yes" : "no"); } catch { /* private mode */ }
      setS({ k: "done", clear, counts: await counts(page) });
    } catch { setS({ k: "failed", clear }); }
  };

  return (
    <aside className="wc" aria-labelledby={`wc-${page}`}>
      <p id={`wc-${page}`} className="wc-q">Was this {what} clear?</p>
      {s.k === "ask" || s.k === "sending" ? (
        <div className="wc-acts">
          <button type="button" disabled={s.k === "sending"} onClick={() => answer(true)}>Yes</button>
          <button type="button" disabled={s.k === "sending"} onClick={() => answer(false)}>Not really</button>
        </div>
      ) : null}
      <p className="wc-said" role="status">
        {s.k === "done" && <>Thanks. {s.counts && s.counts.yes + s.counts.no > 0 ? <>{s.counts.yes} of {s.counts.yes + s.counts.no} people who answered found this {what} clear. {s.counts.caveat ?? "Rough counts: one answer per browser, nothing else is kept."}</> : <>Only that answer is kept: no name, no reading, nothing else.</>}{!s.clear && " What was unclear can be asked of CardioBot, at the bottom right."}</>}
        {s.k === "off" && <>Thanks. Counting isn&rsquo;t working here right now, so your answer wasn&rsquo;t kept.</>}
        {s.k === "failed" && <>That couldn&rsquo;t be sent just now. <button type="button" className="pen-link" onClick={() => answer(s.clear)}>Try again</button></>}
      </p>
    </aside>
  );
}

async function counts(page: string): Promise<Counts | null> {
  try {
    const r = await fetch(`${API_URL}/v1/clear?page=${encodeURIComponent(page)}`);
    return r.ok ? ((await r.json()) as Counts) : null;
  } catch { return null; }
}

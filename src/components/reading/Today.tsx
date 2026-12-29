"use client";
/** Measurements that need a doctor the same day, in the server's fixed sentences, each with the page its limit comes from. */
import { said, webSource, type Today as Item } from "@/lib/cardiosense/safety";
import { useLang } from "@/lib/prefs/useLens";
import "./now.css";

export function Today({ items, headed = true }: { items: Item[]; /** false when the page's headline already says it */ headed?: boolean }) {
  const lang = useLang();
  if (!items.length) return null;
  return (
    <section className="today" aria-label="See a doctor today" data-testid="today">
      {headed && <p className="today-h">See a doctor today</p>}
      <ul>
        {items.map((x) => {
          const s = webSource(x.source);
          return (
            <li key={x.code}>
              {x.of && <p className="today-of">{x.of}</p>}
              <p>{said(x, lang)}</p>
              {s && <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

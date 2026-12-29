import type { Metadata } from "next";
import Link from "next/link";
import { CHANGES, NEXT } from "./changes";
import "./changes.css";

export const metadata: Metadata = { title: "What changed | CardioSense", description: "What is new and what was fixed in CardioSense, day by day." };

const KIND = { new: "New", better: "Better", fixed: "Fixed" } as const;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function ChangesPage() {
  return (
    <div className="chg">
      <header className="chg-open">
        <p className="kick">Logbook</p>
        <h1 className="display-l">What changed</h1>
        <p className="lede">What is new and what was fixed, newest first, in the words you would use for it.</p>
      </header>
      <section className="chg-day chg-next" aria-labelledby="next-h">
        <h2 className="chg-date" id="next-h">What&rsquo;s next</h2>
        <ul>{NEXT.map((n) => <li key={n.title}><h3 className="title-sub">{n.title}</h3><p>{n.what}</p></li>)}</ul>
      </section>
      <ol className="chg-days">
        {CHANGES.map((d) => (
          <li key={d.date} className="chg-day">
            <h2 className="chg-date"><time dateTime={d.date}>{day(d.date)}</time></h2>
            <ul className="chg-list">
              {d.changes.map((c) => (
                <li key={c.title} className="chg-item" data-kind={c.kind}>
                  <span className="chg-kind">{KIND[c.kind]}</span>
                  <div>
                    <h3 className="title-sub">{c.title}</h3>
                    <p>{c.what}</p>
                    {c.href && <Link href={c.href} className="pen-link">Try it</Link>}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

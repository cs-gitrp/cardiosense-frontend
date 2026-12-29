import "./system.css";
import Link from "next/link";

export interface InsteadProps {
  title: string;
  what: string;
  today: readonly { href: string; label: string; detail: string }[];
}

/** For an address that no longer leads anywhere: says why, and where to go instead. Never a dead end. */
export function InsteadScreen({ title, what, today }: InsteadProps) {
  return (
    <div className="sys">
      <h1 className="display-xl">{title}</h1>
      <p className="lede">{what}</p>
      <section className="today" aria-labelledby="today-h">
        <h2 id="today-h" className="sr-only">Where to go instead</h2>
        <ul>
          {today.map((t) => (
            <li key={t.href}><Link href={t.href}><b>{t.label}</b><span>{t.detail}</span></Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export const TODAY = {
  read: { href: "/read", label: "Read a recording", detail: "A file, a photo, a scan or a watch strip, and what the models can and can’t tell from it." },
  keep: { href: "/my-heart", label: "My heart", detail: "Keep readings on this device, compare them over time and print a page for your doctor." },
  evidence: { href: "/evidence", label: "Evidence", detail: "How each model scored on test ECGs it never saw, finding by finding." },
} as const;

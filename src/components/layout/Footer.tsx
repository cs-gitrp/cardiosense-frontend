import Link from "next/link";
import { NAV_LINKS } from "./links";

const REPO = "https://github.com/cs-gitrp/cardiosense-backend";

export default function Footer() {
  return (
    <footer className="relative z-10 mt-20 border-t border-border bg-surface py-10">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-[2fr_1fr_1fr] lg:px-8">
        <div className="space-y-2">
          <p className="font-display text-base font-semibold text-text">CardioSense</p>
          <p className="max-w-md text-sm text-text-muted">
            The ECG reader that knows when it can&apos;t tell. A research demonstration, not a medical device: every result
            must be read by a qualified clinician.
          </p>
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text-subtle">Use it</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {NAV_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="text-text-muted hover:text-accent">{l.label}</Link></li>
            ))}
            <li><Link href="/lab/viewer" className="text-text-muted hover:text-accent">ECG viewer</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text-subtle">Open source</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><a href={REPO} target="_blank" rel="noopener noreferrer" className="text-text-muted hover:text-accent">Backend and models</a></li>
            <li><a href="https://github.com/cs-gitrp/cardiosense-frontend" target="_blank" rel="noopener noreferrer" className="text-text-muted hover:text-accent">This website</a></li>
            <li><a href="https://physionet.org/content/ptb-xl/" target="_blank" rel="noopener noreferrer" className="text-text-muted hover:text-accent">PTB-XL dataset</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

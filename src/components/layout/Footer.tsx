import Link from "next/link";
import { Wordmark } from "./Wordmark";
import { ROOMS } from "./links";

const REPO = "https://github.com/cs-gitrp";

export default function Footer() {
  return (
    <footer className="cs-foot" aria-label="Footer">
      <div className="cs-foot-rooms">
        {ROOMS.map((r) => (
          <div key={r.verb}>
            <p>{r.verb}</p>
            <ul>{r.places.map((p) => <li key={p.href}><Link href={p.href}>{p.name}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <Wordmark />
      <div className="cs-fine">
        <span>Not a medical device and not a diagnosis: for learning, and for talking to your doctor.</span>
        <nav aria-label="Source code"><a href={`${REPO}/cardiosense-frontend`} target="_blank" rel="noopener noreferrer">Website code</a><a href={`${REPO}/cardiosense-backend`} target="_blank" rel="noopener noreferrer">Models and backend code</a></nav>
      </div>
    </footer>
  );
}

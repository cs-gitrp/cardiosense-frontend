import "@/components/system/system.css";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Offline | CardioSense", robots: { index: false } };

/** Shown when there is no connection and this page was never opened before. Says what still works. */
export default function OfflinePage() {
  return (
    <div className="sys">
      <h1 className="display-xl">No signal, still a heartbeat.</h1>
      <p className="lede">
        This device is offline, and this page wasn&rsquo;t opened here before. Some of CardioSense works without a connection; reading a new
        recording and CardioBot need one.
      </p>
      <ul className="sys-offline">
        <li><Link href="/my-heart" className="pen-link">My heart</Link><span>Your saved readings live in this browser.</span></li>
        <li><Link href="/learn/playground" className="pen-link">The playground</Link><span>Its model runs on this device.</span></li>
        <li><Link href="/learn" className="pen-link">The heart atlas</Link><span>The pages you have opened before.</span></li>
      </ul>
    </div>
  );
}

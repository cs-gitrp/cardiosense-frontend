"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Unplugged } from "@/components/system/Unplugged";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert">
      <div className="sys">
        <h1 className="display-xl">This page lost its signal.</h1>
        <p className="lede">It&rsquo;s a fault in the page, not in your file or your heart. Try again; if it happens twice, reload, or start over from Read.</p>
        <div className="sys-acts">
          <button type="button" onClick={reset} className="btn-primary">Try again</button>
          <Link href="/read" className="btn-secondary">Read a recording</Link>
        </div>
        {error.digest && <p className="sys-ref">Reference {error.digest}</p>}
      </div>
      <Unplugged onPlug={reset} hint="Or plug it back in" />
    </div>
  );
}

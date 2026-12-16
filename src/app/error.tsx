"use client";
import Link from "next/link";
import { useEffect } from "react";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto flex min-h-[60vh] max-w-lg flex-col justify-center py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-text">This page ran into a problem</h1>
      <p className="mt-3 text-text-muted">
        It&apos;s a fault in the page, not in your file. Try again; if it happens again, reload, or start over from Read an ECG.
      </p>
      {error.digest && <p className="mt-3 font-mono text-xs text-text-subtle">Reference {error.digest}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={reset} className="btn-primary">Try again</button>
        <Link href="/read" className="btn-secondary">Read an ECG</Link>
      </div>
    </div>
  );
}

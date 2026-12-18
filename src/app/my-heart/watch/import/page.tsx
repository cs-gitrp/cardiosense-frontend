import type { Metadata } from "next";
import { Suspense } from "react";
import ImportWatch from "./ImportWatch";

export const metadata: Metadata = { title: "Add watch ECGs | My heart | CardioSense" };

export default function ImportWatchPage() {
  return (
    <Suspense fallback={null}>
      <ImportWatch />
    </Suspense>
  );
}

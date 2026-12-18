import type { Metadata } from "next";
import { Suspense } from "react";
import GuidePage from "./GuidePage";

export const metadata: Metadata = {
  title: "Ask the guide | CardioSense",
  description: "Ask about an ECG reading in plain words or Hinglish. Every answer comes from the reading and cited guidance, with links to its proof.",
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GuidePage />
    </Suspense>
  );
}

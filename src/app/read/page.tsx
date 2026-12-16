import type { Metadata } from "next";
import { Suspense } from "react";
import ReadFlow from "./ReadFlow";

export const metadata: Metadata = {
  title: "Read an ECG | CardioSense",
  description: "Upload an ECG recording or open a demo, and see what the models read, and where they can't tell.",
};

export default function ReadPage() {
  return (
    <Suspense fallback={null}>
      <ReadFlow />
    </Suspense>
  );
}

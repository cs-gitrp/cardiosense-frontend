import type { Metadata } from "next";
import { Suspense } from "react";
import MapRoom from "./MapRoom";

export const metadata: Metadata = {
  title: "The model's map | CardioSense",
  description: "21,799 labelled ECGs as the model sees them, in 3D: where an ECG lands, its nearest neighbours with their cardiologist labels, and what familiarity can and can't show.",
};

export default function MapPage() {
  return (
    <Suspense>
      <MapRoom />
    </Suspense>
  );
}

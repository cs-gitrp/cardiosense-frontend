import type { Metadata } from "next";
import { Suspense } from "react";
import ImportPhotos from "./ImportPhotos";

export const metadata: Metadata = { title: "Add old printouts | My heart | CardioSense" };

export default function ImportPhotosPage() {
  return (
    <Suspense fallback={null}>
      <ImportPhotos />
    </Suspense>
  );
}

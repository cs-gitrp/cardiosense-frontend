import type { Metadata } from "next";
import StripPrint from "./StripPrint";

export const metadata: Metadata = { title: "Watch ECG for your doctor | My heart | CardioSense" };

export default function StripPrintPage({ params }: { params: { id: string } }) {
  return <StripPrint id={decodeURIComponent(params.id)} />;
}

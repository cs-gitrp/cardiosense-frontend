import type { Metadata } from "next";
import StripView from "./StripView";

export const metadata: Metadata = { title: "Watch ECG | My heart | CardioSense" };

export default function StripPage({ params }: { params: { id: string } }) {
  return <StripView id={decodeURIComponent(params.id)} />;
}

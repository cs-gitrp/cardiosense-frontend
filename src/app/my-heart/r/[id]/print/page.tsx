import type { Metadata } from "next";
import PrintView from "./PrintView";

export const metadata: Metadata = { title: "Doctor PDF | My heart | CardioSense" };

export default function PrintPage({ params }: { params: { id: string } }) {
  return <PrintView id={decodeURIComponent(params.id)} />;
}

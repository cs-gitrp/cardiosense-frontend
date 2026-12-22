import type { Metadata } from "next";
import { SharedReadingView } from "@/components/share/SharedReadingView";

/** Private to whoever has the link: never indexed, and no other site is told the address. */
export const metadata: Metadata = {
  title: "A shared reading | CardioSense",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
};

export default function SharedPage({ params }: { params: { share: string } }) {
  return <SharedReadingView key={params.share} id={params.share} />;
}

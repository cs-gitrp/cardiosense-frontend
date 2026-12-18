import type { Metadata } from "next";
import HomePilot from "@/components/home/HomePilot";

export const metadata: Metadata = {
  title: "CardioSense: heart recordings, read in plain words",
  description: "Bring an ECG from a watch, a printout, a photo or a file. CardioSense draws it out, reads it, and tells you plainly what it can say and what it can't. A research demonstration, not a medical device.",
};

/** The home page: one continuous experience timed by a real recording's heartbeat. The previous home is at /classic. */
export default function Home() {
  return <HomePilot />;
}

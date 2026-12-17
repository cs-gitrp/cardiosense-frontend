import type { Metadata } from "next";
import SeeDemo from "./SeeDemo";

export const metadata: Metadata = {
  title: "See your heart | CardioSense",
  description: "A living heart timed by the measurements, the heart's 3D electrical loop, and every beat as a sound, shown on a stored normal ECG.",
};

export default function SeePage() {
  return <SeeDemo />;
}

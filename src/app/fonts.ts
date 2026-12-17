import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";

// Self-hosted at build time (no font CDN at runtime). Open licences (OFL).
export const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap", axes: ["wdth"] });
export const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
export const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const fontVars = `${sans.variable} ${serif.variable} ${mono.variable}`;

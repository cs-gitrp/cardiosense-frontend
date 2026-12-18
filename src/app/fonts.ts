import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";

// Self-hosted at build time (no font CDN at runtime). Open licences (OFL).
export const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap", axes: ["wdth"] });
export const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
export const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const fontVars = `${sans.variable} ${serif.variable} ${mono.variable}`;

// The home page's own type (SIL OFL, files in ./fonts): Mona Sans (variable width) for display, Atkinson Hyperlegible Next for text,
// its mono for measurements.
import localFont from "next/font/local";
export const homeDisplay = localFont({ src: "./fonts/monasans.woff2", weight: "200 900", variable: "--font-hd", display: "swap" });
export const homeText = localFont({ src: "./fonts/atkinson.woff2", weight: "200 800", variable: "--font-ht", display: "swap" });
export const homeMono = localFont({ src: "./fonts/atkmono.woff2", weight: "200 800", variable: "--font-hm", display: "swap" });
export const homeFontVars = `${homeDisplay.variable} ${homeText.variable} ${homeMono.variable}`;

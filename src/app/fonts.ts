import localFont from "next/font/local";

// Self-hosted (SIL OFL, files in ./fonts): Mona Sans (variable width and weight) speaks loudly, Atkinson Hyperlegible Next is
// for reading, and its mono for measurements.
const display = localFont({ src: "./fonts/monasans.woff2", weight: "200 900", variable: "--font-hd", display: "swap" });
const text = localFont({ src: "./fonts/atkinson.woff2", weight: "200 800", variable: "--font-ht", display: "swap" });
const mono = localFont({ src: "./fonts/atkmono.woff2", weight: "200 800", variable: "--font-hm", display: "swap" });
export const fontVars = `${display.variable} ${text.variable} ${mono.variable}`;

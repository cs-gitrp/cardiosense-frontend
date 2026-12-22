import type { MetadataRoute } from "next";

/** What a phone shows when CardioSense is added to its home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CardioSense",
    short_name: "CardioSense",
    description: "Read an ECG in plain words, and see when it can't tell.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f7ede8",
    theme_color: "#f7ede8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Read a recording", url: "/read" },
      { name: "My heart", url: "/my-heart" },
      { name: "Ask CardioBot", url: "/guide" },
    ],
  };
}

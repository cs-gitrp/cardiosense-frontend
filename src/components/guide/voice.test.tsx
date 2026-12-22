import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReadAloud, SpeakButton, spoken } from "./voice";

let said: { text: string; lang: string } | null = null;
class Utter { text: string; lang = ""; rate = 1; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.text = t; } }
let made: { lang: string; started: boolean } | null = null;
class Rec { lang = ""; interimResults = false; continuous = false; onresult = null; onend = null; onerror = null; start() { made = { lang: this.lang, started: true }; } stop() {} abort() {} }
beforeEach(() => {
  said = null; made = null; localStorage.clear();
  vi.stubGlobal("SpeechSynthesisUtterance", Utter);
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { cancel: vi.fn(), speak: (u: Utter) => { said = { text: u.text, lang: u.lang }; } } });
  (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = Rec;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("reads an answer aloud without its citation numbers", () => {
  expect(spoken("Your QRS is 133 ms [1]. Usual under 120 [2][3].")).toBe("Your QRS is 133 ms. Usual under 120.");
  render(<ReadAloud text="Your QRS is 133 ms [1]." />);
  fireEvent.click(screen.getByRole("button", { name: /Read aloud/ }));
  expect(said).toEqual({ text: "Your QRS is 133 ms.", lang: "en-IN" });
  expect(screen.getByRole("button", { name: /Stop/ })).toBeTruthy();
});

it("says where the sound goes before the first time it listens, and listens only after yes", () => {
  render(<SpeakButton onText={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Speak your question" }));
  expect(screen.getByRole("dialog", { name: "Before you speak" }).textContent).toMatch(/Google in Chrome, Microsoft in Edge/);
  expect(made).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "I’ll type" }));
  expect(made).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Speak your question" }));
  fireEvent.click(screen.getByRole("button", { name: "Speak" }));
  expect(made).toEqual({ lang: "en-IN", started: true });
});

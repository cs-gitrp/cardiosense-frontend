import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { citationTarget } from "@/lib/guide/citations";
import { resetGuideStatus } from "@/lib/guide/useGuideChat";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { GuideChat } from "./GuideChat";
import type { GuideChatState } from "@/lib/guide/useGuideChat";
import { Companion, placeName, publicPage } from "./Companion";

let path = "/learn/playground";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
const FLAGS = { red_flag: false, refused: false, fallback_used: false, follow_up: false, off_topic: false, injection: false, not_configured: false };
let sent: Record<string, unknown>[] = [];
beforeEach(() => {
  resetGuideStatus(); sent = []; path = "/learn/playground";
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).endsWith("/status")) return new Response(JSON.stringify({ configured: true, models: [] }));
    const body = JSON.parse(String(init!.body)); sent.push(body);
    return new Response(JSON.stringify({ kind: "answer", answer: body.messages.length ? "At least 150 minutes a week [1]." : "Hi there.", citations: [], follow_up: null, chips: [], language: "en", flags: FLAGS }));
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const ui = () => render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><Companion /></PrefsProvider>);

it("asks nothing until opened, then talks without a reading and says which page it is on", async () => {
  ui();
  expect(sent).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Ask CardioBot" }));
  expect(await screen.findByText("Hi there.")).toBeTruthy();
  expect(sent[0]).toMatchObject({ messages: [], page: "/learn/playground" });
  expect(sent[0]).not.toHaveProperty("reading"); expect(sent[0]).not.toHaveProperty("reading_id");
  expect(screen.getByRole("dialog", { name: "CardioBot" }).textContent).toContain("On this page: Playground");
});

it("shows a general answer's numbers, and keeps the conversation when the page changes", async () => {
  const { unmount } = ui();
  fireEvent.click(screen.getByRole("button", { name: "Ask CardioBot" }));
  await screen.findByText("Hi there.");
  const box = screen.getByLabelText("Your question");
  fireEvent.change(box, { target: { value: "how much should I walk?" } }); fireEvent.keyDown(box, { key: "Enter" });
  expect(await screen.findByText(/At least 150 minutes a week/)).toBeTruthy();
  unmount(); path = "/evidence"; ui();
  fireEvent.click(screen.getByRole("button", { name: "Ask CardioBot" }));
  expect(await screen.findByText(/At least 150 minutes a week/)).toBeTruthy();
  expect(sent).toHaveLength(2);
});

it("Escape closes it and gives the focus back; it steps aside on its own page", async () => {
  const { rerender } = ui();
  const face = screen.getByRole("button", { name: "Ask CardioBot" });
  fireEvent.click(face); await screen.findByText("Hi there.");
  fireEvent.keyDown(screen.getByLabelText("Your question"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(face);
  path = "/guide";
  rerender(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><Companion /></PrefsProvider>);
  expect(screen.queryByRole("button", { name: "Ask CardioBot" })).toBeNull();
});

it("names the page, and only follows site citations that stay on the site", () => {
  expect([placeName("/"), placeName("/learn/afib"), placeName("/learn/playground"), placeName("/nope")]).toEqual(["Home", "The heart atlas", "Playground", null]);
  expect([publicPage("/"), publicPage("/my-heart/r/abc123"), publicPage("/learn/afib"), publicPage("/r/secretsecret")]).toEqual(["/", "/my-heart", "/learn", undefined]);
  expect(citationTarget({ ref: 1, kind: "site", url: "/lab/break-it" })).toEqual({ type: "page", href: "/lab/break-it" });
  for (const url of ["//evil.example", "https://evil.example", "javascript:alert(1)"]) expect(citationTarget({ ref: 1, kind: "site", url }).type).toBe("none");
});

it.each([["self_harm", ["tel:14416", "tel:112"]], ["collapse", ["tel:112"]], ["stroke", ["tel:112"]], [undefined, ["tel:112"]]])("emergency card, %s: the server's words and the right numbers in order", (care, hrefs) => {
  const text = "These are the server's own words.";
  const answer = { kind: "emergency", answer: text, citations: [], follow_up: null, chips: [], language: "en", flags: { ...FLAGS, red_flag: true, care } };
  const chat = { turns: [{ role: "assistant", answer, text, replaced: false }], busy: false, error: null, configured: true, chips: [], full: false, send: () => {}, retry: () => {}, reset: () => {} } as unknown as GuideChatState;
  render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><GuideChat chat={chat} general /></PrefsProvider>);
  const card = screen.getByTestId("guide-emergency");
  expect(Array.from(card.querySelectorAll("a")).map((a) => a.getAttribute("href"))).toEqual(hrefs);
  expect(card.textContent).toContain(text);
  expect(card.textContent).not.toMatch(/chest/i);
});

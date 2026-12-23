import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WasClear } from "./WasClear";

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
type Call = { url: string; init?: RequestInit };
const serve = (post: number, counts?: { yes: number; no: number }) => {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (init?.method === "POST") return new Response(null, { status: post });
    return counts ? new Response(JSON.stringify(counts)) : new Response("{}", { status: 503 });
  }));
  return calls;
};

it("sends only the page and the answer, then shows the counts and remembers this browser answered", async () => {
  const calls = serve(204, { yes: 31, no: 5 });
  render(<WasClear page="/learn/afib" />);
  fireEvent.click(screen.getByRole("button", { name: "Yes" }));
  await screen.findByText(/31 of 36 people who answered found this page clear/);
  expect(JSON.parse(String(calls[0].init!.body))).toEqual({ page: "/learn/afib", clear: true });
  expect(localStorage.getItem("cs-clear:/learn/afib")).toBe("yes");
  cleanup();
  render(<WasClear page="/learn/afib" />);
  expect(screen.queryByRole("button", { name: "Yes" })).toBeNull();
  await screen.findByText(/31 of 36/);
});

it("says plainly when counting isn't switched on, and keeps nothing", async () => {
  serve(503);
  render(<WasClear page="/limits" />);
  fireEvent.click(screen.getByRole("button", { name: "Not really" }));
  await screen.findByText(/Counting isn.t working here right now, so your answer wasn.t kept/);
  expect(localStorage.getItem("cs-clear:/limits")).toBeNull();
});

it("offers a retry when sending fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  render(<WasClear page="/limits" />);
  fireEvent.click(screen.getByRole("button", { name: "Yes" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy());
});

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SyncDoor } from "@/components/keep/WatchDoor";
import { memoryBackend } from "@/lib/keep/backend";
import { setKeepStore } from "@/lib/keep/client";
import { KeepStore } from "@/lib/keep/store";
import { formatKey, newRecoveryKey } from "@/lib/sync/crypto";
import Sync from "@/app/my-heart/sync/Sync";   // after the mock of next/navigation (vi.mock is hoisted)
import { KeySlip } from "./KeySlip";

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/my-heart/sync",
  useSearchParams: () => search,
}));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => { localStorage.clear(); search = new URLSearchParams(); setKeepStore(new KeepStore(memoryBackend())); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the key slip", () => {
  it("shows the key in its 14 numbered groups beside a code for a camera", async () => {
    const k = await formatKey(newRecoveryKey());
    render(<KeySlip formatted={k} />);
    const groups = screen.getByRole("list", { name: /recovery key/i }).querySelectorAll("li");
    expect(groups).toHaveLength(14);
    expect(Array.from(groups, (g) => g.textContent!.slice(2)).join("-")).toBe(k);
    expect(screen.getByRole("img", { name: /code a phone camera can read/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /print the slip/i })).toBeTruthy();
  });
});

describe("the door on My heart", () => {
  it("invites when signed out, and says where it stands when signed in", async () => {
    const { unmount } = render(<SyncDoor />);
    expect(screen.getByRole("link", { name: /keep in sync/i }).getAttribute("href")).toBe("/my-heart/sync");
    unmount();
    localStorage.setItem("cs-sync-session", JSON.stringify({ token: "t", account: "a", expiresAt: Date.now() + 1e6, how: "dev" }));
    localStorage.setItem("cs-sync-last:a", "2026-12-24T08:30:00Z");
    render(<SyncDoor />);
    await screen.findByText(/kept in sync, last on/i);
    expect(screen.getByRole("link", { name: /sync now/i })).toBeTruthy();
  });
});

describe("the sync page", () => {
  it("says plainly when sync is not set up, and offers the export instead", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, { sign_in_available: false, mode: "off" })));
    render(<Sync />);
    await screen.findByText(/isn’t set up on this server yet/i);
    expect(screen.getByRole("link", { name: /export from my heart/i })).toBeTruthy();
  });

  it("signs in locally in development, then asks for the key to be kept before anything is sent", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push(`${init.method ?? "GET"} ${url.replace(/^https?:\/\/[^/]+/, "")}`);
      if (url.endsWith("/v1/account/status")) return json(200, { sign_in_available: true, mode: "development" });
      if (url.endsWith("/v1/account/dev-token")) return json(200, { token: "tok", id: "tester", expires_in_minutes: 60 });
      if (url.endsWith("/v1/readings")) return json(200, { readings: [], max_readings: 50 });
      return new Response(null, { status: 204 });
    }));
    render(<Sync />);
    const name = await screen.findByLabelText(/a name for this test account/i);
    fireEvent.change(name, { target: { value: "tester" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in locally/i }));
    const groups = await screen.findByRole("list", { name: /recovery key/i });
    const last = groups.querySelectorAll("li")[13].textContent!.slice(2);
    const go = screen.getByRole("button", { name: /i’ve kept it/i }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(calls.some((c) => c.startsWith("PUT"))).toBe(false);           // nothing leaves before the key is kept
    fireEvent.change(screen.getByLabelText(/type the last group/i), { target: { value: last.toLowerCase() } });
    expect(go.disabled).toBe(false);
    fireEvent.click(go);
    await waitFor(() => expect(calls).toContain("PUT /v1/readings/cs-key-check"));
    await screen.findByRole("button", { name: /sync now/i });
    expect(localStorage.getItem("cs-sync-key:tester")).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){13}$/);
  });

  it("asks for the key on a second device, and refuses one that is mistyped", async () => {
    localStorage.setItem("cs-sync-session", JSON.stringify({ token: "tok", account: "tester", expiresAt: Date.now() + 1e6, how: "dev" }));
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/v1/readings")
      ? json(200, { readings: [{ id: "cs-key-check", bytes: 90, created_at: "", updated_at: "t1" }], max_readings: 50 })
      : json(200, { sign_in_available: true, mode: "development" })));
    render(<Sync />);
    const box = await screen.findByLabelText(/^recovery key$/i);
    fireEvent.change(box, { target: { value: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345" } });
    fireEvent.click(screen.getByRole("button", { name: /open my readings/i }));
    await screen.findByText(/doesn’t look like a whole key/i);
  });
});

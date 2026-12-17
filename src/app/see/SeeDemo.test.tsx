import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import example from "../../../public/examples/ptbxl00057_norm.json";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import SeeDemo from "./SeeDemo";

vi.mock("next/link", () => ({ default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => <a href={href} {...p}>{children}</a> }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const renderPage = () => render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><SeeDemo /></PrefsProvider>);

describe("/see", () => {
  it("explains the three tools on the stored example and links to reading your own", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => example })));
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "See your heart" })).toBeTruthy();
    expect(screen.getByText("Opening the example…")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Read your own ECG/ }).getAttribute("href")).toBe("/read");
    await waitFor(() => expect(screen.getByTestId("see-your-heart")).toBeTruthy());
    expect(screen.getByText(/one beat travelling through a schematic heart/)).toBeTruthy();
    // the section keeps its heading for screen readers without repeating the page title on screen
    expect(screen.getByRole("heading", { level: 2, name: "See your heart" }).className).toBe("sr-only");
  });
  it("says so when the example can't be opened, and retries", async () => {
    const f = vi.fn(async () => ({ ok: false, json: async () => ({}) }));
    vi.stubGlobal("fetch", f);
    renderPage();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/could not be opened/));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });
});

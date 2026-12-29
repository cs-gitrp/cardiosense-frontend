import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { FindingView } from "./FindingView";

// Every statement has a test-fold example today; this checks the page stays honest if a future snapshot has none.
vi.mock("@/lib/cardiosense/findings/atlas", async (orig) => ({
  ...(await orig<typeof import("@/lib/cardiosense/findings/atlas")>()),
  examplesFor: () => [],
}));
// this finding also has a scene of its own, with recordings of its own (missingbeat.test.tsx)
vi.mock("./MissingBeat", () => ({ MissingBeat: () => null }));

afterEach(cleanup);

describe("a finding without examples", () => {
  it("says there is none instead of showing a stand-in", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<PrefsProvider initial={{ theme: "light", lens: "learner", lang: "en" }}><FindingView code="2AVB" /></PrefsProvider>);
    expect(screen.getByText(/There is no example of this finding in the PTB-XL test set/)).toBeTruthy();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByText(/CC BY/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("says so in Hinglish too", () => {
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "hinglish" }}><FindingView code="2AVB" /></PrefsProvider>);
    expect(screen.getByText(/is finding ka koi example nahi hai/)).toBeTruthy();
  });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import { ApiError } from "@/lib/cardiosense/client";
import type { Analysis } from "@/lib/cardiosense/types";
import type { ReadingMeta } from "@/lib/keep/types";
import { OpenError, shareUrl } from "@/lib/share/share";
import { PrintSheet } from "@/components/keep/PrintSheet";
import { ShareReading, SharedLinks } from "./ShareReading";
import { SharedReadingView } from "./SharedReadingView";

const api = vi.hoisted(() => ({ make: vi.fn(), stop: vi.fn(), open: vi.fn(), status: vi.fn() }));
vi.mock("@/lib/share/share", async (orig) => ({ ...(await orig<typeof import("@/lib/share/share")>()), makeShare: api.make, stopShare: api.stop, openShare: api.open, sharingStatus: api.status }));
vi.mock("@/components/reading/ReadingView", () => ({ ReadingView: ({ title, badge, actions }: Record<string, React.ReactNode>) => <div><h1>{title}</h1>{badge}{actions}</div> }));

const analysis = norm as unknown as Analysis;
const meta = { id: "r1", title: "Ravi_Kumar_ECG.pdf", recordedAt: "2026-12-12", note: { tags: ["palpitations"], text: "after coffee", updatedAt: "2026-12-12T00:00:00Z" } } as unknown as ReadingMeta;
const link = (id = "a".repeat(22)) => ({ id, key: "k".repeat(43), token: "t".repeat(32), expiresAt: new Date(Date.now() + 5 * 86400e3).toISOString(), readingId: "r1", for: "doctor" as const });

beforeEach(() => { localStorage.clear(); Object.values(api).forEach((f) => f.mockReset()); api.status.mockResolvedValue({ available: true }); });
afterEach(cleanup);
const openDialog = async () => { fireEvent.click(screen.getByRole("button", { name: /^Share/ })); await screen.findByTestId("share"); };

describe("sharing a reading", () => {
  it("sends the note only while it is ticked, and never the title", async () => {
    api.make.mockResolvedValue(link());
    render(<ShareReading meta={meta} analysis={analysis} />);
    await openDialog();
    expect(api.make).not.toHaveBeenCalled(); // opening the dialog shares nothing
    const go = screen.getByRole("button", { name: "Make the link" }) as HTMLButtonElement;
    await waitFor(() => expect(go.disabled).toBe(false));
    fireEvent.click(screen.getByRole("radio", { name: /Family/ }));
    fireEvent.click(screen.getByRole("radio", { name: "7 days" }));
    fireEvent.click(go);
    await waitFor(() => expect(api.make).toHaveBeenCalledTimes(1));
    expect(api.make.mock.calls[0][0].note).toBe(meta.note);
    expect(api.make.mock.calls[0][1]).toEqual({ days: 7, for: "family", readingId: "r1" });
    expect(screen.getByTestId("share").textContent).toMatch(/its date,? .*and your note, but no name/);
    fireEvent.click(screen.getByRole("checkbox", { name: /symptom note/ }));
    expect(screen.getByTestId("share").textContent).not.toMatch(/your note, but/);
    await waitFor(() => expect(go.disabled).toBe(false));
    fireEvent.click(go);
    await waitFor(() => expect(api.make).toHaveBeenCalledTimes(2));
    expect(api.make.mock.calls[1][0].note).toBeNull();
    expect(JSON.stringify(api.make.mock.calls)).not.toContain("Ravi");
  });

  it("shows a working link with its code, and stops it only when asked twice", async () => {
    localStorage.setItem("cs-shares", JSON.stringify([link()]));
    render(<ShareReading meta={meta} analysis={analysis} />);
    expect(screen.getByRole("button", { name: "Shared (1 link)" })).toBeTruthy();
    await openDialog();
    const row = screen.getByTestId("share-link");
    expect((within(row).getByLabelText("The link") as HTMLInputElement).value).toMatch(/\/r\/a{22}\?lens=clinician#k{43}$/);
    expect(within(row).getByRole("img", { name: /QR code/ })).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: /Stop this link/ }));
    expect(api.stop).not.toHaveBeenCalled();
    api.stop.mockRejectedValue(new ApiError("unreachable", "x"));
    fireEvent.click(within(row).getByRole("button", { name: /stop it for everyone/ }));
    expect(await within(row).findByText(/still works/)).toBeTruthy(); // a failure never looks like a success
  });

  it("says when sharing is off, or a link could not be made", async () => {
    api.status.mockResolvedValue({ available: false });
    const { unmount } = render(<ShareReading meta={meta} analysis={analysis} />);
    await openDialog();
    expect(await screen.findByText(/Sharing isn't available right now/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Make the link" })).toBeNull();
    unmount();
    api.status.mockRejectedValue(new ApiError("unreachable", "x")); // unknown: let them try
    api.make.mockRejectedValue(new ApiError("unreachable", "x"));
    render(<ShareReading meta={meta} analysis={analysis} />);
    await openDialog();
    const go = screen.getByRole("button", { name: "Make the link" }) as HTMLButtonElement;
    await waitFor(() => expect(go.disabled).toBe(false));
    fireEvent.click(go);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Nothing was shared/);
  });

  it("lists every working link, whichever reading it was made from", () => {
    const { container, unmount } = render(<SharedLinks />);
    expect(container.textContent).toBe("");
    unmount();
    localStorage.setItem("cs-shares", JSON.stringify([link(), { ...link("b".repeat(22)), readingId: "deleted" }]));
    render(<SharedLinks />);
    expect(screen.getAllByTestId("share-link")).toHaveLength(2);
  });
});

describe("the doctor's printed page", () => {
  it("prints a code only when it is given a live link, and says until when it works", () => {
    const m = { ...meta, savedAt: "2026-12-12T00:00:00Z" } as ReadingMeta;
    const { rerender } = render(<PrintSheet meta={m} analysis={analysis} personName="" />);
    expect(screen.queryByTestId("print-qr")).toBeNull();
    rerender(<PrintSheet meta={m} analysis={analysis} personName="" link={{ url: shareUrl(link(), "https://cs.example"), until: "20 Jan 2027" }} />);
    const q = screen.getByTestId("print-qr");
    expect(q.textContent).toContain("until 20 Jan 2027");
    expect(within(q).getByRole("img", { name: /QR code/ })).toBeTruthy();
  });
});

describe("opening a shared reading", () => {
  const got = { analysis, recordedAt: "2026-12-12", note: { tags: ["chestPain"], text: "", updatedAt: "2026-12-12T00:00:00Z" }, sharedAt: "2026-12-13T10:00:00Z", expiresAt: "2027-01-12T10:00:00Z" };
  it("shows it with its dates, says who vouches for it (nobody), and puts emergency help first", async () => {
    api.open.mockResolvedValue(got);
    render(<SharedReadingView id="x" />);
    const page = await screen.findByTestId("shared-reading");
    expect(page.textContent).toMatch(/12 Dec 2026/);
    expect(page.textContent).toMatch(/doesn't know who they are/);
    expect(page.firstElementChild).toBe(screen.getByTestId("emergency"));
  });
  it.each([["gone", /no longer works/], ["incomplete", /missing its last part/], ["unreadable", /can't be opened/]] as const)("explains a link that is %s", async (why, said) => {
    api.open.mockRejectedValue(new OpenError(why));
    render(<SharedReadingView id="x" />);
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toMatch(said);
  });
  it("can try again when the server can't be reached", async () => {
    api.open.mockRejectedValueOnce(new ApiError("unreachable", "x")).mockResolvedValue(got);
    render(<SharedReadingView id="x" />);
    fireEvent.click(await screen.findByRole("button", { name: /again/i }));
    expect(await screen.findByTestId("shared-reading")).toBeTruthy();
  });
});

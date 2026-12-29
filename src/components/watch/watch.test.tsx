import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import { ApiError } from "@/lib/cardiosense/client";
import type { Analysis } from "@/lib/cardiosense/types";
import { memoryBackend } from "@/lib/keep/backend";
import { setKeepStore } from "@/lib/keep/client";
import { KeepStore } from "@/lib/keep/store";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import card from "@/lib/watch/fixtures/watch-model.json";
import response from "@/lib/watch/fixtures/watch-response.json";
import { beatTestOf } from "@/lib/watch/strip";
import type { WatchModelCard, WatchResponse, WatchStrip } from "@/lib/watch/types";
import { makeZip } from "@/lib/watch/zip.test";
import { Uploader } from "@/components/reading/Uploader";
import Diary from "@/app/my-heart/watch/Diary";
import StripView from "@/app/my-heart/watch/s/[id]/StripView";
import MyHeart from "@/app/my-heart/MyHeart";
import { ClinicCompareView } from "./ClinicCompareView";
import { ImportPanel } from "./ImportPanel";
import { Trace, tracePath } from "./WatchTrace";

let params = new URLSearchParams();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/my-heart/watch",
  useSearchParams: () => params,
}));

const R = response as unknown as WatchResponse;
const CARD = card as unknown as WatchModelCard;
const strips = () => JSON.parse(JSON.stringify(R.strips)) as WatchStrip[];
let store: KeepStore;

function renderIn(lens: Lens, ui: React.ReactElement, lang: Lang = "en") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
}

beforeEach(() => {
  store = new KeepStore(memoryBackend());
  setKeepStore(store);
  params = new URLSearchParams();
  push.mockReset();
});
afterEach(() => {
  cleanup();
  setKeepStore(null);
});

async function papa() {
  const p = await store.addProfile("Papa");
  await store.saveStrips(p.id, strips(), beatTestOf(CARD));
  params = new URLSearchParams(`p=${p.id}`);
  return { p, list: await store.strips(p.id) };
}
const inconclusive = (list: Awaited<ReturnType<typeof papa>>["list"]) => list.find((s) => s.day === "2026-12-05")!;

describe("the trace", () => {
  it("marks every beat by type and shades the noisy parts", () => {
    const s = strips()[6]; // poor recording, noisy 10-25 s
    const noisy = s.noise.segments.filter((g) => g.issues.some((i) => i !== "baseline wander"));
    const { container } = render(<Trace values={s.display.signal} fs={s.display.fs} seconds={10} beats={s.beats.list} noise={noisy} label="strip" />);
    expect(container.querySelectorAll("[data-beat]").length).toBe(s.beats.list.filter((b) => b.t < 10).length);
    const inc = strips()[1];
    const { container: c2 } = render(<Trace values={inc.display.signal} fs={inc.display.fs} beats={inc.beats.list} label="inc" />);
    expect(c2.querySelectorAll('[data-beat="V"]').length).toBe(3);
    expect(c2.querySelectorAll('[data-beat="S"]').length).toBe(2);
    expect(c2.querySelectorAll("[data-row]").length).toBe(3); // 30 s in 10 s rows
  });

  it("lifts the pen over gaps", () => {
    expect(tracePath([0, 0.1, null, 0.2, 0.3], 1, 0, 5).match(/M/g)).toHaveLength(2);
  });
});

describe("diary", () => {
  it("lists strips by day with the watch's label, the calm status and early beats; clinic ECGs as the baseline", async () => {
    const { p } = await papa();
    await store.save({ analysis: norm as unknown as Analysis, title: "Clinic ECG", source: { kind: "demo", name: "x" }, profileId: p.id, recordedAt: "2026-12-05" });
    renderIn("me", <Diary />);
    await screen.findByText("Papa's watch diary");
    expect(screen.getByText("7 strips · 1 clinic ECGs")).toBeTruthy();
    const day5 = document.querySelector('[data-day="2026-12-05"][data-testid="diary-day"]') as HTMLElement;
    expect(within(day5).getByTestId("clinic-row").textContent).toContain("Clinic 12-lead · baseline");
    expect(within(day5).getByText("Watch: “Inconclusive”")).toBeTruthy();
    expect(within(day5).getByText(/5 early beats · 2 upper · 3 lower chamber/)).toBeTruthy();
    expect(within(day5).getByText("Reason found")).toBeTruthy();
    // calm: three unchanged strips within the hour on 10 Dec are not the latest, so no banner
    expect(screen.queryByTestId("calm-banner")).toBeNull();
    // never red for normal: the sinus strip's dot is the calm green
    expect(document.querySelector('[data-status="classified"] span')!.className).toContain("bg-ok");
  });

  it("filters to inconclusive strips only, keeping the clinic baseline", async () => {
    const { p } = await papa();
    await store.save({ analysis: norm as unknown as Analysis, title: "Clinic ECG", source: { kind: "demo", name: "x" }, profileId: p.id, recordedAt: "2026-12-01" });
    renderIn("me", <Diary />);
    await screen.findByText("Papa's watch diary");
    expect(screen.getAllByTestId("strip-row")).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: "Only inconclusive" }));
    expect(screen.getAllByTestId("strip-row")).toHaveLength(6);
    expect(screen.getAllByTestId("clinic-row")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Only with symptoms" }));
    expect(screen.queryAllByTestId("strip-row")).toHaveLength(0);
    expect(screen.getByText("No strips match this choice.")).toBeTruthy();
  });

  it("shows the calm banner when the latest strips said the same", async () => {
    const p = await store.addProfile("Papa");
    await store.saveStrips(p.id, strips().slice(3, 6), null);
    params = new URLSearchParams(`p=${p.id}`);
    renderIn("me", <Diary />);
    const b = await screen.findByTestId("calm-banner");
    expect(b.textContent).toContain("Stop for now. 3 strips in 9 minutes said the same");
  });

  it("speaks Hinglish", async () => {
    await papa();
    renderIn("me", <Diary />, "hinglish");
    expect(await screen.findByText("Papa ki watch diary")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sirf inconclusive" })).toBeTruthy();
  });

  it("puts each day of strips on the My heart timeline", async () => {
    await papa();
    renderIn("me", <MyHeart />);
    await waitFor(() => expect(screen.getAllByTestId("strip-day")).toHaveLength(5));
    expect(screen.getByRole("heading", { name: /Watch diary/ })).toBeTruthy();
  });
});

describe("strip page", () => {
  it("opens with the reason in plain words, how firm it is and its source, the marked trace and the honest limits", async () => {
    const { list } = await papa();
    renderIn("me", <StripView id={inconclusive(list).id} />);
    const why = await screen.findByTestId("why");
    expect(within(why).getByRole("heading", { name: "Why your watch said “Inconclusive”" })).toBeTruthy();
    expect(within(why).getByTestId("reason").textContent).toBe(
      "We found 5 early (extra) beats in 30\u00a0s. Extra beats make the rhythm irregular, and an irregular rhythm the watch app isn’t built to recognize can come back “Inconclusive”.");
    expect(within(why).getByText("A possible reason")).toBeTruthy();
    expect(within(why).queryByText("Possible: it may explain it")).toBeNull();   // the line above already says so
    expect(within(why).getByText(/It doesn’t name extra beats/)).toBeTruthy();
    expect(within(why).getByRole("link", { name: /Read the source/ }).getAttribute("href")).toBe("https://support.apple.com/en-us/120278");
    expect(screen.getByTestId("pac-limit").textContent).toBe(
      "A count of zero early beats from the upper chambers does not rule them out: this detector finds about 1 in 5 of them on the standard test.");
    expect(screen.getByTestId("shows").textContent).toContain("5 early beats: 2 from the upper chambers, 3 from the lower.");
    expect(screen.getByRole("img", { name: /39 beats, of which 2 early beats from the upper chambers and 3 from the lower/ })).toBeTruthy();
    expect(screen.queryByTestId("methods")).toBeNull();
    expect(screen.queryByTestId("learner-howto")).toBeNull();
  });

  it("Learner: how to spot early beats; Clinician: the AAMI numbers and rule sources", async () => {
    const { list } = await papa();
    renderIn("learner", <StripView id={inconclusive(list).id} />);
    expect((await screen.findByTestId("learner-howto")).textContent).toContain("no P wave before it");
    cleanup();
    renderIn("clinician", <StripView id={inconclusive(list).id} />);
    const m = await screen.findByTestId("methods");
    expect(m.textContent).toContain("PVC sensitivity 98.9%, positive predictivity 73.9%; PAC sensitivity 18.9%, positive predictivity 51.9%");
    expect(m.textContent).toContain("extra_beats");
    expect(m.textContent).toContain("cut-off 0.10 from that paper");
    expect(m.textContent).not.toMatch(/not validated|people report|user reports|plans\//);
    expect(screen.getByTestId("rhythm").querySelector("table")).toBeTruthy();
  });

  it("says the high rate in Hinglish, numbers untouched", async () => {
    const { list } = await papa();
    const fast = list.find((s) => s.labelKind === "high_rate")!;
    renderIn("me", <StripView id={fast.id} />, "hinglish");
    const why = await screen.findByTestId("why");
    expect(within(why).getByRole("heading", { name: "Aapki watch ne “Heart Rate Over 150” kyun kaha" })).toBeTruthy();
    expect(within(why).getByTestId("reason").textContent).toBe("Heart rate lagbhag 158\u00a0bpm thi, us range se upar jo watch classify karti hai.");
  });

  it("names the noisy seconds for a poor recording", async () => {
    const { list } = await papa();
    renderIn("me", <StripView id={list.find((s) => s.labelKind === "poor_recording")!.id} />);
    expect((await screen.findByTestId("reason")).textContent).toContain("(10–15\u00a0s, 15–20\u00a0s, 20–25\u00a0s)");
  });

  it("chest pain or fainting: 112 help first, before anything else", async () => {
    const { list } = await papa();
    const id = inconclusive(list).id;
    renderIn("me", <StripView id={id} />);
    await screen.findByTestId("why");
    fireEvent.click(screen.getByRole("button", { name: "Fainting" }));
    await waitFor(async () => expect((await store.strip(id))!.meta.note?.tags).toEqual(["fainting"]));
    const help = await waitFor(() => screen.getAllByTestId("emergency")[0]);
    const page = help.parentElement!;
    expect(page.firstElementChild).toBe(help);
    expect(within(help).getByRole("link", { name: /Call 112/ }).getAttribute("href")).toBe("tel:112");
  });

  it("nothing changed since the last strip: side by side, once more then stop, and the rule", async () => {
    const { list } = await papa();
    const tenth = list.filter((s) => s.day === "2026-12-10").sort((a, b) => a.recorded!.localeCompare(b.recorded!));
    renderIn("me", <StripView id={tenth[1].id} />);
    const calm = await screen.findByTestId("calm");
    expect(within(calm).getByRole("heading", { name: "Nothing changed since your last strip" })).toBeTruthy();
    expect(within(calm).getByText("Previous strip, 08:00")).toBeTruthy();
    expect(within(calm).getByText("This strip, 08:04")).toBeTruthy();
    expect(within(calm).getByTestId("calm-advice").textContent).toBe("You may record once more. If it says the same, stop for now: more strips won’t tell you more.");
    expect(calm.textContent).toContain("twice the square root of their sum");
    cleanup();
    renderIn("me", <StripView id={tenth[2].id} />);
    expect((await screen.findByTestId("calm-advice")).textContent).toContain("Stop for now. 3 strips in 9 minutes");
  });

  it("not found", async () => {
    renderIn("me", <StripView id="nope" />);
    expect(await screen.findByText("This strip isn’t in this browser")).toBeTruthy();
  });
});

describe("compare with the clinic lead I", () => {
  it("shows both traces, the rate with its 10 bpm rule, early beats side by side, and the rhythms", async () => {
    const p = await store.addProfile("Papa");
    const m = await store.save({ analysis: norm as unknown as Analysis, title: "Clinic ECG", source: { kind: "demo", name: "x" }, profileId: p.id, recordedAt: "2026-11-20" });
    await store.saveStrips(p.id, strips(), null);
    const s = (await store.strips(p.id)).find((x) => x.labelKind === "high_rate")!;
    const st = (await store.strip(s.id))!;
    renderIn("learner", <ClinicCompareView meta={st.meta} strip={st.strip} reading={m} analysis={norm as unknown as Analysis} />);
    expect(screen.getByTestId("cmp-rate").textContent).toMatch(/Up \d+ bpm since the earlier one/);
    expect(screen.getByTestId("cmp-rate").textContent).toContain("a change is called at 10 bpm or more");
    expect(screen.getByTestId("cmp-early").textContent).toContain("Not compared");
    expect(screen.getByTestId("compare-verdict").textContent).toBe("Something differs: see below.");
    expect(screen.getAllByRole("img")).toHaveLength(2);
  });
});

// ── import ─────────────────────────────────────────────────────────

const CSV = "Name,Test\nRecorded Date,2026-12-01 10:00:00 +0530\nClassification,Sinus Rhythm\n\n1\n";
const exportZip = () => new File([makeZip([
  { name: "apple_health_export/export.xml", data: "<HealthData/>" },
  ...Array.from({ length: 3 }, (_, i) => ({ name: `apple_health_export/electrocardiograms/ecg_${i}.csv`, data: CSV })),
]).bytes as BlobPart], "export.zip");

describe("import", () => {
  it("shows what will be sent (never export.xml), sends, saves for the chosen person and reports", async () => {
    const p = await store.addProfile("Papa");
    const post = vi.fn(async (files: File[]) => ({ ...R, strips: R.strips.slice(0, files.length) }));
    renderIn("me", <ImportPanel profiles={await store.profiles()} profileId={p.id} onProfile={vi.fn()} initialFiles={[exportZip()]} post={post} card={async () => CARD} />);
    const sent = await screen.findByTestId("what-is-sent");
    expect(sent.textContent).toContain("From export.zip: only the 3 ECG files in its electrocardiograms folder.");
    expect(sent.textContent).toContain("including export.xml with your other health data) stays on this device");
    fireEvent.click(within(sent).getByRole("button", { name: "Send and save for Papa" }));
    const done = await screen.findByTestId("import-done");
    expect(done.textContent).toContain("3 strips saved for Papa.");
    expect(post.mock.calls[0][0].map((f: File) => f.name)).toEqual(["ecg_0.csv", "ecg_1.csv", "ecg_2.csv"]);
    expect(await store.strips(p.id)).toHaveLength(3);
    expect((await store.strips(p.id))[0].beatTest?.pacSe).toBeCloseTo(0.189, 3);
    expect(within(done).getByRole("link", { name: /Open Papa's watch diary/ }).getAttribute("href")).toBe(`/my-heart/watch?p=${p.id}`);
  });

  it("429: stops, keeps what was saved, and continues from the failed batch", async () => {
    const p = await store.addProfile("Papa");
    const many = Array.from({ length: 60 }, (_, i) => new File([CSV], `ecg_${i}.csv`));
    let calls = 0;
    const post = vi.fn(async (files: File[]) => {
      calls++;
      if (calls === 2) throw new ApiError("rate_limited", "slow", [], 429, 20);
      return { ...R, strips: strips().slice(0, 1).map((s) => ({ ...s, file: files[0].name })) };
    });
    renderIn("me", <ImportPanel profiles={await store.profiles()} profileId={p.id} onProfile={vi.fn()} initialFiles={many} post={post} card={async () => { throw new Error("offline"); }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Send and save for Papa" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Too many readings in a short time");
    expect(alert.textContent).toContain("Wait 20 seconds");
    expect(alert.textContent).toContain("Stopped after 1 of 2 batches.");
    expect(await store.strips(p.id)).toHaveLength(1);
    fireEvent.click(within(alert).getByRole("button", { name: /Try again/ }));
    await screen.findByText("2 strips saved for Papa.");
    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[2][0][0].name).toBe("ecg_50.csv");
    // the card failed: the limits fall back to words without a number
    expect((await store.strips(p.id))[0].beatTest).toBeNull();
  });

  it("422 from the server: the files' problems are listed and nothing is saved", async () => {
    const p = await store.addProfile("Papa");
    const post = vi.fn(async () => { throw new ApiError("invalid", "No watch ECG could be read.", ["watch.pdf: its tracing is a picture: not supported yet"], 422); });
    renderIn("me", <ImportPanel profiles={await store.profiles()} profileId={p.id} onProfile={vi.fn()} initialFiles={[new File(["%PDF"], "watch.pdf")]} post={post} card={async () => CARD} />);
    fireEvent.click(await screen.findByRole("button", { name: "Send and save for Papa" }));
    const done = await screen.findByTestId("import-done");
    expect(done.textContent).toContain("No strip could be read from these files.");
    expect(done.textContent).toContain("watch.pdf: its tracing is a picture: not supported yet");
  });

  it("offline: says so and offers to try again", async () => {
    const p = await store.addProfile("Papa");
    const post = vi.fn(async () => { throw new ApiError("offline", "This device is offline."); });
    renderIn("me", <ImportPanel profiles={await store.profiles()} profileId={p.id} onProfile={vi.fn()} initialFiles={[new File([CSV], "a.csv")]} post={post} card={async () => CARD} />);
    fireEvent.click(await screen.findByRole("button", { name: "Send and save for Papa" }));
    expect((await screen.findByRole("alert")).textContent).toContain("You’re offline");
  });

  it("refuses files that aren't watch ECGs, in Hinglish too", async () => {
    const p = await store.addProfile("Papa");
    renderIn("me", <ImportPanel profiles={await store.profiles()} profileId={p.id} onProfile={vi.fn()} initialFiles={[new File(["x"], "photo.jpg")]} post={vi.fn()} card={async () => CARD} />, "hinglish");
    const sent = await screen.findByTestId("what-is-sent");
    expect(sent.textContent).toContain("Bhejne ke liye kuch nahi hai.");
    expect(sent.textContent).toContain("photo.jpg: watch ECG file nahi hai");
  });
});

describe("/read hands watch ECGs to the diary", () => {
  it("an Apple export chosen on /read goes to the watch diary instead of the 12-lead reader", async () => {
    const onSubmit = vi.fn(), onWatch = vi.fn();
    renderIn("me", <Uploader onSubmit={onSubmit} busy={false} onWatch={onWatch} />);
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [exportZip()] } });
    const go = await screen.findByRole("button", { name: "Open in the watch diary" });
    expect(screen.getByRole("status").textContent).toContain("These are watch ECGs");
    fireEvent.click(go);
    expect(onWatch).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("a 12-lead file still goes to the reader", async () => {
    const onSubmit = vi.fn(), onWatch = vi.fn();
    renderIn("me", <Uploader onSubmit={onSubmit} busy={false} onWatch={onWatch} />);
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [new File(["I,II\n1,2\n"], "ecg.csv")] } });
    const read = await screen.findByRole("button", { name: "Read this ECG" });
    await new Promise((r) => setTimeout(r, 20));
    fireEvent.click(read);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onWatch).not.toHaveBeenCalled();
  });
});

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { EcgViewer } from "@/components/ecg";
import { PrintSheet } from "@/components/keep/PrintSheet";
import { ReadingView } from "@/components/reading/ReadingView";
import type { GuideSource } from "@/lib/guide/client";
import { rulesFirst } from "@/lib/guide/citations";
import { askInOrder, loadQuestions, saveQuestions } from "@/lib/guide/questions";
import type { GuideAnswer } from "@/lib/guide/types";
import { resetGuideStatus, useGuideChat } from "@/lib/guide/useGuideChat";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import type { ReadingMeta } from "@/lib/keep/types";
import { AppointmentCard } from "./AppointmentCard";
import { GuideChat } from "./GuideChat";
import { usePrintQuestions } from "./usePrintQuestions";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/read",
  useSearchParams: () => new URLSearchParams(),
}));

const A = crbbb as unknown as Analysis;
const demo: GuideSource = { kind: "demo", id: "ptbxl00172_crbbb", analysis: A };
const FLAGS = { red_flag: false, refused: false, fallback_used: false, follow_up: false, off_topic: false, injection: false, not_configured: false };

function ans(p: Partial<Omit<GuideAnswer, "flags">> & { flags?: Partial<GuideAnswer["flags"]> }): GuideAnswer {
  return { kind: "answer", answer: "", citations: [], follow_up: null, chips: [], language: "en", ...p, flags: { ...FLAGS, ...p.flags } };
}

const GREETING = ans({
  kind: "greeting",
  answer: "I have your reading: 1 likely finding(s) and 1 can't-tell [1]. What would you like to know?",
  citations: [{ ref: 1, kind: "reading", field: "diagnosis.statements", label: "likely findings", value: "1" }],
  chips: ["What does my reading show?", "Is it serious?"],
});
const MEANING = ans({
  answer: "Your QRS duration is 133 ms (usual under 120 ms) [1]. Complete right bundle branch block: likely, 92% [2]. Move most days: at least 150 minutes a week [3].",
  citations: [
    { ref: 1, kind: "reading", field: "measurements.qrs_ms", label: "QRS duration", value: "133 ms" },
    { ref: 2, kind: "library", code: "CRBBB", label: "Complete right bundle branch block", url: "https://doi.org/10.1161/x" },
    { ref: 3, kind: "habit", id: "move", label: "Move most days", url: "https://www.who.int/x" },
  ],
  chips: ["How accurate is this?"],
  flags: { fallback_used: true },
});
const SERIOUS = ans({
  kind: "follow_up",
  answer: "Before I answer: do you have any symptoms?",
  follow_up: { kind: "symptoms", question: "Before I answer: do you have any symptoms?", chips: ["No symptoms", "Sometimes, not now", "Yes, right now"] },
  chips: ["No symptoms", "Sometimes, not now", "Yes, right now"],
  flags: { follow_up: true },
});
const EMERGENCY = ans({
  kind: "emergency",
  language: "hinglish",
  answer: "Agar abhi seene mein dard hai: turant 112 call karein.",
  chips: ["Main ab safe hoon, meri reading samjhaayein"],
  flags: { red_flag: true },
});
const REFUSAL = ans({ kind: "refusal", answer: "I can't advise on medicines. What your reading shows: QRS 133 ms [1].", citations: MEANING.citations.slice(0, 1), flags: { refused: true } });
const INVENTED = ans({ answer: "Your QRS duration is 777 ms [1].", citations: MEANING.citations.slice(0, 1) });

type Reply = GuideAnswer | { status: number; body?: unknown; headers?: Record<string, string> };
let replies: Record<string, Reply>;
let configured: boolean;
let calls: { url: string; body: Record<string, unknown> | null }[];

function respond(r: Reply) {
  if ("status" in r && typeof r.status === "number") return new Response(JSON.stringify(r.body ?? { error: "x" }), { status: r.status, headers: r.headers });
  return new Response(JSON.stringify(r), { status: 200 });
}

beforeEach(() => {
  resetGuideStatus();
  configured = false;
  calls = [];
  replies = {
    "": GREETING,
    "What does CRBBB mean?": MEANING,
    "Is it serious?": SERIOUS,
    "seene mein dard ho raha hai": EMERGENCY,
    "Should I take aspirin?": REFUSAL,
    "Invent": INVENTED,
  };
  vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url: u, body });
    if (u.endsWith("/v1/guide/status")) return new Response(JSON.stringify({ configured, models: [] }));
    if (u.endsWith("/v1/guide/appointment")) {
      return new Response(JSON.stringify({
        language: body.language,
        questions: [
          { text: "My QRS duration was 133 ms (usual under 120 ms) [1]. Is that something to watch?", plain: "My QRS duration was 133 ms (usual under 120 ms). Is that something to watch?", based_on: "measurement:qrs", citations: [] },
          { text: "x", plain: "My heart rate was 555 bpm. Is that fine?", based_on: "measurement:heart_rate", citations: [] },
          { text: "x", plain: "Which symptoms should make me seek help straight away?", based_on: "symptoms", citations: [] },
        ],
        note: "",
      }));
    }
    if (u.endsWith("/v1/guide/chat")) {
      const msgs = body.messages as { role: string; content: string }[];
      const last = [...msgs].reverse().find((m) => m.role === "user")?.content ?? "";
      return respond(replies[msgs.length && msgs.at(-1)!.role === "user" ? last : ""] ?? MEANING);
    }
    return new Response("{}", { status: 404 });
  }));
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Harness({ onField, tapped }: { onField?: (f: string) => void; tapped?: Parameters<typeof GuideChat>[0]["tapped"] }) {
  const chat = useGuideChat(demo, "me", "en");
  return <GuideChat chat={chat} onField={onField} tapped={tapped} />;
}
function inPrefs(ui: React.ReactElement, lang: Lang = "en", lens: Lens = "me") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
}
const chatCalls = () => calls.filter((c) => c.url.endsWith("/v1/guide/chat"));
async function ask(text: string) {
  const box = screen.getByLabelText("Your question");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: "Enter" });
}

describe("the fixed safety rules speak first", () => {
  const SAYS = "The QT time is very long (517 ms after correcting for the rate). Show this to a doctor today, with a list of your medicines.";
  const rule = { ref: 1, kind: "safety", field: "safety.LONG_QT", label: "AHA/ACCF 2010", url: "https://pmc.ncbi.nlm.nih.gov/x", says: SAYS };
  const said = `${SAYS.slice(0, -1)} [1].`;

  it("takes a rule's sentence out of the answer wherever it stands, and leaves one it can't find", () => {
    expect(rulesFirst(`${said} Your QRS is 133 ms [2].`, [rule])).toEqual({ rules: [rule], rest: "Your QRS is 133 ms [2]." });
    expect(rulesFirst(`Any symptoms? ${said}`, [rule])).toEqual({ rules: [rule], rest: "Any symptoms?" });
    expect(rulesFirst(said, [rule])).toEqual({ rules: [rule], rest: "" });
    expect(rulesFirst("Something else [1].", [rule])).toEqual({ rules: [], rest: "Something else [1]." });
  });

  it("stands above the answer, once, with its source", async () => {
    replies["Can I run?"] = ans({ answer: `${said} Your QRS duration is 133 ms [2].`, citations: [rule, { ...MEANING.citations[0], ref: 2 }], flags: { safety_first: true } });
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await ask("Can I run?");
    const box = await screen.findByTestId("guide-rule");
    expect(box.textContent).toContain(SAYS);
    expect(within(box).getByRole("link", { name: /AHA/ }).getAttribute("href")).toBe(rule.url);
    expect(document.body.textContent!.split("The QT time is very long").length).toBe(2);
    expect(screen.getByText(/Your QRS duration is 133 ms/)).toBeTruthy();
  });

  it("stays when the rest of the answer is held back for a number that isn't the reading's", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    replies["Can I run?"] = ans({ answer: `${said} Your QRS duration is 777 ms.`, citations: [rule], flags: { safety_first: true } });
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await ask("Can I run?");
    expect((await screen.findByTestId("guide-rule")).textContent).toContain("Show this to a doctor today");
    expect(document.body.textContent).not.toContain("777");
  });

  it("an answer about a dropped beat points at the trace that shows it, and only then", async () => {
    const lost = { lost: 2, of: 9, seconds: 10, way: "growing" as const, row: 1, told: [], rate: 42 }, onLadder = vi.fn();
    const Block = () => { const chat = useGuideChat(demo, "me", "en"); return <GuideChat chat={chat} lost={lost} onLadder={onLadder} />; };
    replies["What does it show?"] = ans({ answer: "Second degree AV block, possible [1].", citations: [{ ref: 1, kind: "finding", field: "diagnosis.statements.2AVB", label: "Second degree AV block" }] });
    replies["QRS?"] = MEANING;
    inPrefs(<Block />);
    await screen.findByText(/I have your reading/);
    await ask("QRS?");
    await screen.findByText(/at least 150 minutes/);
    expect(screen.queryByText("The trace shows it too.")).toBeNull();
    await ask("What does it show?");
    expect((await screen.findByText("The trace shows it too.")).closest("p")!.textContent).toContain("2 signals out of 9 from the upper chambers got no beat in 10 seconds.");
    fireEvent.click(screen.getByRole("button", { name: "See them one by one" }));
    expect(onLadder).toHaveBeenCalledOnce();
  });
});

describe("the conversation", () => {
  it("greets from what it knows, with suggested questions, and says honestly when no model is set up", async () => {
    inPrefs(<Harness />);
    expect(await screen.findByText(/I have your reading: 1 likely finding/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Is it serious?" })).toBeTruthy();
    expect(screen.getByText("You could ask")).toBeTruthy();
    expect(await screen.findByTestId("guide-not-configured")).toBeTruthy();
    expect(chatCalls()[0].body).toMatchObject({ reading_id: "ptbxl00172_crbbb", messages: [], lens: "me", language: "en" });
  });

  it("hides the not-set-up note when a model is set up", async () => {
    configured = true;
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await waitFor(() => expect(calls.some((c) => c.url.endsWith("/status"))).toBe(true));
    expect(screen.queryByTestId("guide-not-configured")).toBeNull();
  });

  it("renders an answer with its citations: reading fields show the place, findings open the atlas, sources open outside", async () => {
    const onField = vi.fn();
    inPrefs(<Harness onField={onField} />);
    await screen.findByText(/I have your reading/);
    await ask("What does CRBBB mean?");
    expect(await screen.findByText(/Your QRS duration is 133 ms/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: /Source 1: QRS duration, 133 ms/ })[0]);
    expect(onField).toHaveBeenCalledWith("measurements.qrs_ms");
    const atlas = screen.getAllByRole("link", { name: /Source 2: Complete right bundle branch block/ })[0];
    expect(atlas.getAttribute("href")).toBe("/learn/crbbb");
    const habit = screen.getAllByRole("link", { name: /Source 3: Move most days/ })[0];
    expect(habit.getAttribute("href")).toBe("https://www.who.int/x");
    expect(habit.getAttribute("target")).toBe("_blank");
    expect(habit.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText("Built from your reading's facts")).toBeTruthy();
    // the history goes back with the next message, without citation markers
    await ask("Is it serious?");
    await screen.findByText(/Before I answer/);
    const sent = chatCalls().at(-1)!.body!.messages as { role: string; content: string }[];
    expect(sent.map((m) => m.role)).toEqual(["assistant", "user", "assistant", "user"]);
    expect(sent[2].content).not.toMatch(/\[\d\]/);
  });

  it("asks a follow-up with quick-reply chips that send the reply", async () => {
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    fireEvent.click(screen.getByRole("button", { name: "Is it serious?" }));
    expect(await screen.findByText("Quick replies")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "No symptoms" }));
    await waitFor(() => expect((chatCalls().at(-1)!.body!.messages as { content: string }[]).at(-1)!.content).toBe("No symptoms"));
  });

  it("puts a red flag first, as an emergency card that calls 112", async () => {
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await ask("seene mein dard ho raha hai");
    const card = await screen.findByTestId("guide-emergency");
    expect(card.getAttribute("role")).toBe("alert");
    const call = within(card).getByRole("link", { name: /Call 112/ });
    expect(call.getAttribute("href")).toBe("tel:112");
    expect(within(card).getByText(/turant 112 call karein/)).toBeTruthy();
  });

  it("never holds back help because of a phone number the reading doesn't have", async () => {
    replies["I want to end it"] = ans({ kind: "emergency", answer: "Please call Tele MANAS on 14416 now.", flags: { red_flag: true, care: "self_harm" } });
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await ask("I want to end it");
    const card = await screen.findByTestId("guide-emergency");
    expect(card.textContent).toContain("Please call Tele MANAS on 14416 now.");
    expect(within(card).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["tel:14416", "tel:112"]);
  });

  it("renders a refusal kindly, with what the reading shows", async () => {
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await ask("Should I take aspirin?");
    expect(await screen.findByText("This one is for your doctor")).toBeTruthy();
    expect(screen.getByText(/I can't advise on medicines/)).toBeTruthy();
  });

  it("replaces an answer with a number the reading does not have, and logs nothing of it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    await ask("Invent");
    expect(await screen.findByText(/I can't show this answer safely/)).toBeTruthy();
    expect(screen.queryByText(/777/)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toMatch(/777|QRS/);
  });

  it.each([
    [{ status: 429, headers: { "retry-after": "12" } }, /Wait 12 seconds/],
    [{ status: 500 }, /had a problem answering/],
    [{ status: 503 }, /had a problem answering/],
  ])("explains an error (%o) and retries", async (reply, words) => {
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    replies["Fails"] = reply as Reply;
    await ask("Fails");
    expect(await screen.findByText(words)).toBeTruthy();
    replies["Fails"] = MEANING;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Your QRS duration is 133 ms/)).toBeTruthy();
  });

  it("says so when offline", async () => {
    inPrefs(<Harness />);
    await screen.findByText(/I have your reading/);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => { throw new TypeError("Failed to fetch"); });
    await ask("anything");
    expect(await screen.findByText(/You're offline/)).toBeTruthy();
  });

  it("sends a tapped wave with the question, and a default question for it", async () => {
    const onClear = vi.fn();
    function WithTap() {
      const chat = useGuideChat(demo, "learner", "en");
      return <GuideChat chat={chat} tapped={{ lead: "V2", t_ms: 1240, wave: "T" }} onClearTapped={onClear} />;
    }
    inPrefs(<WithTap />);
    await screen.findByText(/I have your reading/);
    expect(screen.getByTestId("guide-tapped").textContent).toContain("About the T wave in lead V2, at 1.24 s");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(chatCalls()).toHaveLength(2));
    expect(chatCalls()[1].body).toMatchObject({ lens: "learner", tapped: { lead: "V2", t_ms: 1240, wave: "T" } });
    expect((chatCalls()[1].body!.messages as { content: string }[]).at(-1)!.content).toBe("What is this?");
    expect(onClear).toHaveBeenCalled();
  });

  it("speaks Hinglish when the site does, and sends the site language", async () => {
    inPrefs(<Harness />, "hinglish");
    await screen.findByText(/I have your reading/);
    expect(screen.getByLabelText("Aapka sawaal")).toBeTruthy();
    expect(screen.getByText("Aap pooch sakte hain")).toBeTruthy();
    expect(screen.getByText(/Chhote jawab, seedha aapki reading se/)).toBeTruthy();
  });
});

describe("on a reading", () => {
  it("opens as a dialog from the launcher, traps focus, and closes with Escape", async () => {
    inPrefs(<ReadingView analysis={A} title="Demo CRBBB" guide={{ demoId: "ptbxl00172_crbbb" }} />);
    const launcher = screen.getByTestId("guide-launcher");
    act(() => launcher.focus());
    fireEvent.click(launcher);
    const dialog = await screen.findByRole("dialog", { name: /CardioBot/ });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(await within(dialog).findByText(/I have your reading/)).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
    // Tab from the last control comes back to the first
    const focusables = within(dialog).getAllByRole("button").filter((b) => !(b as HTMLButtonElement).disabled);
    act(() => focusables.at(-1)!.focus());
    fireEvent.keyDown(document, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /CardioBot/ })).toBeNull();
    expect(document.activeElement).toBe(launcher);
    // the conversation is kept: reopening asks for no new greeting
    fireEvent.click(launcher);
    await screen.findByRole("dialog", { name: /CardioBot/ });
    expect(chatCalls()).toHaveLength(1);
  });

  it("a cited reading field closes the panel and shows that place on the reading", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const rects = vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
      return [{}] as unknown as DOMRectList;
    });
    inPrefs(<ReadingView analysis={A} title="Demo CRBBB" guide={{ demoId: "ptbxl00172_crbbb" }} />);
    fireEvent.click(screen.getByTestId("guide-launcher"));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/I have your reading/);
    await ask("What does CRBBB mean?");
    await within(dialog).findByText(/Your QRS duration is 133 ms/);
    fireEvent.click(within(dialog).getAllByRole("button", { name: /Source 1: QRS duration/ })[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => { vi.advanceTimersByTime(100); });
    const row = document.querySelector('[data-guide-field="measurements.qrs_ms"]')!;
    expect(row.hasAttribute("data-guide-flash")).toBe(true);
    rects.mockRestore();
    vi.useRealTimers();
  });

  it("sends an upload or saved reading as JSON, never its trace", async () => {
    inPrefs(<ReadingView analysis={A} title="my.hea" />);
    fireEvent.click(screen.getByTestId("guide-launcher"));
    await screen.findByText(/I have your reading/);
    const body = chatCalls()[0].body!;
    expect(body.reading_id).toBeUndefined();
    expect(body.reading).toBeDefined();
    expect(body.reading).not.toHaveProperty("display");
  });
});

describe("point and ask", () => {
  const d = A.display;
  it("offers nothing without onAsk", () => {
    render(<EcgViewer data={d} />);
    const paper = screen.getByRole("group", { name: /interactive paper/ });
    fireEvent.keyDown(paper, { key: "m" });
    fireEvent.keyDown(paper, { key: "ArrowRight" });
    expect(screen.queryByRole("group", { name: "Point and ask" })).toBeNull();
  });
  it("emits the lead and time under the cursor", () => {
    const onAsk = vi.fn();
    render(<EcgViewer data={d} onAsk={onAsk} askLabel={(p) => `Ask about ${p.lead}`} />);
    const paper = screen.getByRole("group", { name: /interactive paper/ });
    fireEvent.keyDown(paper, { key: "m" });
    fireEvent.keyDown(paper, { key: "ArrowRight" });
    const bar = screen.getByRole("group", { name: "Point and ask" });
    const btn = within(bar).getByRole("button");
    fireEvent.click(btn);
    expect(onAsk).toHaveBeenCalledTimes(1);
    const p = onAsk.mock.calls[0][0];
    expect(d.leads).toContain(p.lead);
    expect(btn.textContent).toBe(`Ask about ${p.lead}`);
    expect(p.tMs).toBeGreaterThanOrEqual(0);
    expect(p.tMs).toBeLessThanOrEqual(10_000);
    fireEvent.keyDown(paper, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Point and ask" })).toBeNull();
  });
  it("on a reading, opens the guide with the tapped lead, time and wave attached", async () => {
    inPrefs(<ReadingView analysis={A} title="Demo CRBBB" guide={{ demoId: "ptbxl00172_crbbb" }} />);
    const paper = screen.getByRole("group", { name: /interactive paper/ });
    fireEvent.keyDown(paper, { key: "m" });
    fireEvent.keyDown(paper, { key: "ArrowRight" });
    const btn = within(screen.getByRole("group", { name: "Point and ask" })).getByRole("button");
    expect(btn.textContent).toMatch(/^Ask about this (.+ \(\w+\)|point \(\w+\))$/);
    fireEvent.click(btn);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("guide-tapped").textContent).toMatch(/lead \w+, at \d+\.\d\d s/);
    await within(dialog).findByText(/I have your reading/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(chatCalls()).toHaveLength(2));
    const tapped = chatCalls()[1].body!.tapped as { lead: string; t_ms: number; wave: string };
    expect(tapped.lead).toMatch(/^(I|II|III|aVR|aVL|aVF|V[1-6])$/);
    expect(["P", "PR", "QRS", "ST", "T", "between", ""]).toContain(tapped.wave);
  });
});

describe("before your appointment", () => {
  it("what a safety rule found is asked first", () => {
    const q = (plain: string, based_on: string) => ({ text: plain, plain, based_on, citations: [] });
    const res = { language: "en" as const, note: "", questions: [q("e", "symptoms"), q("d", "possible:2AVB"), q("a", "today:heart_rate"), q("b", "unsettled:IMI")] };
    expect(askInOrder(res, A)).toEqual({ all: ["a", "b", "e", "d"], first: ["a", "b"] });
  });

  it("shows the suggested questions, dropping any with a number the reading does not have", async () => {
    inPrefs(<AppointmentCard source={demo} />);
    expect(await screen.findByText(/My QRS duration was 133 ms/)).toBeTruthy();
    expect(screen.getByText(/Which symptoms should make me seek help/)).toBeTruthy();
    expect(screen.queryByText(/555/)).toBeNull();
    expect(screen.getByText(/Save this reading to My heart/)).toBeTruthy();
    const body = calls.find((c) => c.url.endsWith("/appointment"))!.body;
    expect(body).toMatchObject({ reading_id: "ptbxl00172_crbbb", lens: "me", language: "en" });
  });

  it("asks in Hinglish and the lens of the site", async () => {
    inPrefs(<AppointmentCard source={demo} />, "hinglish", "clinician");
    expect(await screen.findByText("Appointment se pehle")).toBeTruthy();
    await screen.findByText(/My QRS duration/);
    expect(calls.find((c) => c.url.endsWith("/appointment"))!.body).toMatchObject({ lens: "clinician", language: "hinglish" });
  });

  it("lets the person edit them, and keeps the edits with a saved reading", async () => {
    inPrefs(<AppointmentCard source={{ kind: "reading", analysis: A }} savedId="r1" />);
    await screen.findByText(/My QRS duration/);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove question 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a question" }));
    const boxes = screen.getAllByRole("textbox");
    fireEvent.change(boxes.at(-1)!, { target: { value: "Can I keep running?" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("Can I keep running?")).toBeTruthy();
    expect(screen.queryByText(/My QRS duration/)).toBeNull();
    expect(loadQuestions("r1")!.questions).toEqual(["Which symptoms should make me seek help straight away?", "Can I keep running?"]);
    cleanup();
    // back later: the person's words, not new suggestions
    inPrefs(<AppointmentCard source={{ kind: "reading", analysis: A }} savedId="r1" />);
    expect(await screen.findByText("Can I keep running?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to the suggested questions" }));
    expect(await screen.findByText(/My QRS duration/)).toBeTruthy();
    expect(loadQuestions("r1")).toBeNull();
  });

  it("explains an error and retries", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => new Response("{}", { status: 500 }));
    inPrefs(<AppointmentCard source={demo} />);
    expect(await screen.findByText(/had a problem answering/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/My QRS duration/)).toBeTruthy();
  });

  it("puts the questions on the doctor's page", () => {
    saveQuestions("r1", ["Is my QRS something to watch?"]);
    const meta = { id: "r1", profileId: "self", title: "CRBBB", source: { kind: "upload", name: "x" }, savedAt: "2026-12-18T09:00:00Z", recordedAt: null, summary: {}, note: null, bytes: 1 } as unknown as ReadingMeta;
    const { rerender } = render(<PrintSheet meta={meta} analysis={A} personName="" questions={loadQuestions("r1")!.questions} />);
    const list = screen.getByTestId("print-questions");
    expect(list.textContent).toContain("Is my QRS something to watch?");
    expect(screen.getByText("Questions I'd like to ask")).toBeTruthy();
    rerender(<PrintSheet meta={meta} analysis={A} personName="" />);
    expect(screen.queryByTestId("print-questions")).toBeNull();
  });

  it("moves the questions to a page of their own when page 2 would run over", () => {
    const tall = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { height: this.classList.contains("keep-page") ? 900 : 10 } as DOMRect;
    });
    const meta = { id: "r1", profileId: "self", title: "CRBBB", source: { kind: "upload", name: "x" }, savedAt: "2026-12-18T09:00:00Z", recordedAt: null, summary: {}, note: null, bytes: 1 } as unknown as ReadingMeta;
    render(<PrintSheet meta={meta} analysis={A} personName="" questions={["One?", "Two?"]} />);
    const page = screen.getByTestId("print-questions-page");
    expect(within(page).getByTestId("print-questions").textContent).toContain("Two?");
    expect(screen.getAllByTestId("print-questions")).toHaveLength(1);
    tall.mockRestore();
  });

  it("the doctor's page uses the person's own questions, else the suggested ones in English", async () => {
    function Show({ id }: { id: string }) {
      const q = usePrintQuestions(id, A);
      return <p data-testid="pq">{q.state === "ready" ? `${q.own}:${q.questions.join("|")}` : q.state}</p>;
    }
    inPrefs(<Show id="new" />, "hinglish");
    await waitFor(() => expect(screen.getByTestId("pq").textContent).toMatch(/^false:My QRS duration/));
    expect(calls.find((c) => c.url.endsWith("/appointment"))!.body).toMatchObject({ language: "en" });
    expect(screen.getByTestId("pq").textContent).not.toContain("555");
    cleanup();
    saveQuestions("kept", ["Mine?"]);
    inPrefs(<Show id="kept" />);
    expect(screen.getByTestId("pq").textContent).toBe("true:Mine?");
  });
});

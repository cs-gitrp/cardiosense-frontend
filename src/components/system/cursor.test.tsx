import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ now: "/read" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.now }));
import { modeOf, PulseCursor } from "./PulseCursor";

afterEach(cleanup);

describe("the site cursor", () => {
  it("turns what a page asked for into a mode, and steps aside where the system says it better", () => {
    expect(modeOf("pointer")).toBe("hov");
    expect([modeOf("grab"), modeOf("grabbing"), modeOf("move")]).toEqual(["grab", "grab", "grab"]);
    expect([modeOf("ew-resize"), modeOf("col-resize"), modeOf("ns-resize")]).toEqual(["ew", "ew", "ns"]);
    expect([modeOf("text"), modeOf("crosshair"), modeOf("not-allowed")]).toEqual(["native", "native", "native"]);
    expect([modeOf("auto"), modeOf("default"), modeOf("none")]).toEqual([null, null, null]);
  });
  it("leaves the home page to its own cursor, and a touch screen or reduced motion to the system's", () => {
    path.now = "/";
    expect(render(<PulseCursor />).container.innerHTML).toBe("");
    cleanup();
    path.now = "/read";
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    render(<PulseCursor />);
    expect(document.documentElement.classList.contains("pc-on")).toBe(false);
    vi.unstubAllGlobals();
  });
});

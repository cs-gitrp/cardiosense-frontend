import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLanding } from "./useLanding";

let grow: () => void, off = vi.fn<() => void>();
const into = vi.fn();
const Page = ({ late }: { late?: boolean }) => { useLanding(5000); return late ? null : <section id="extra-beats" />; };

beforeEach(() => {
  vi.useFakeTimers(); off = vi.fn<() => void>(); into.mockReset();
  vi.stubGlobal("ResizeObserver", class { constructor(f: () => void) { grow = f; } observe() {} disconnect() { off(); grow = () => {}; } });
  Element.prototype.scrollIntoView = into;
  window.location.hash = "#extra-beats";
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); window.location.hash = ""; });

describe("landing on one part of a long page", () => {
  it("goes back to it each time the page above grows, also when the part itself came late", () => {
    const { rerender } = render(<Page late />);
    act(() => grow()); expect(into).not.toHaveBeenCalled();
    rerender(<Page />);
    act(() => grow()); act(() => grow());
    expect(into).toHaveBeenCalledTimes(2);
  });
  it("lets go as soon as the person scrolls, and by itself in the end", () => {
    render(<Page />);
    fireEvent.wheel(window); expect(off).toHaveBeenCalled();
    act(() => grow()); expect(into).not.toHaveBeenCalled();
    cleanup(); off.mockReset(); render(<Page />);
    act(() => { vi.advanceTimersByTime(5001); }); expect(off).toHaveBeenCalled();
  });
  it("does nothing on a page opened without an address inside it", () => {
    window.location.hash = ""; grow = vi.fn(); const before = grow;
    render(<Page />); expect(grow).toBe(before);
  });
});

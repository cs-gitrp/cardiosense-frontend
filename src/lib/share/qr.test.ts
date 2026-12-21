import { describe, expect, it } from "vitest";
import cases from "./qr.fixture.json";
import { qr, qrPath } from "./qr";

/** The fixture's codes equal, square for square, those of the Python `qrcode` package (as did 103 codes over versions
 * 1 to 15 when this was written), and OpenCV reads them back. */
describe("QR codes", () => {
  it.each(cases)("draws the standard code for $text", ({ text, rows }) => {
    expect(qr(text).map((r) => r.map(Number).join(""))).toEqual(rows);
  });
  it("draws every dark square once, inside a quiet border", () => {
    const { text, rows } = cases[2], { path, size } = qrPath(text);
    expect(size).toBe(rows.length + 8);
    const drawn = Array.from(path.matchAll(/M(\d+) (\d+)h(\d+)/g));
    expect(drawn.reduce((n, m) => n + Number(m[3]), 0)).toBe(rows.join("").replace(/0/g, "").length);
    expect(drawn.every((m) => Number(m[1]) >= 4 && Number(m[2]) >= 4 && Number(m[1]) + Number(m[3]) <= size - 4)).toBe(true);
  });
  it("refuses a text that does not fit", () => expect(() => qr("x".repeat(420))).toThrow(/too long/));
});

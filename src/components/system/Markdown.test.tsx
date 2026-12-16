import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import card from "@/lib/cardiosense/fixtures/card.json";
import models from "@/lib/cardiosense/fixtures/models.json";
import { roleCopy } from "@/app/evidence/Evidence";
import type { ModelInfo } from "@/lib/cardiosense/types";
import { Markdown, parseMarkdown } from "./Markdown";

afterEach(cleanup);

describe("Markdown", () => {
  it("reads the real model card: headings, tables, lists, code", () => {
    const kinds = new Set(parseMarkdown(card.model_card_markdown).map((b) => b.t));
    expect(kinds).toEqual(new Set(["h", "p", "ul", "table", "code"]));
    render(<Markdown source={card.model_card_markdown} skipTitle />);
    expect(screen.queryByText(/^Model card:/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Intended use" })).toBeTruthy();
    expect(screen.getAllByRole("table").length).toBeGreaterThan(1);
    expect(screen.getByText("Cleveland Clinic Foundation")).toBeTruthy();
  });

  it("never turns text into HTML", () => {
    const { container } = render(<Markdown source={'<img src=x onerror="alert(1)"> and **bold** and `<b>code</b>`'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("strong")?.textContent).toBe("bold");
  });
});

describe("Evidence roles", () => {
  it("describes each served model in plain words", () => {
    const by = Object.fromEntries((models as unknown as ModelInfo[]).map((m) => [m.name, roleCopy(m)]));
    expect(Object.keys(by)).toHaveLength(5);
    expect(by["ptbxl71-combined"]).toMatch(/first choice/i);
    expect(by["ptbxl71-partial"]).toMatch(/leads missing/);
    expect(by["ptbxl71-light"]).toMatch(/shorter strips/);
    expect(by["ptbxl71-combined-wander"]).toMatch(/0\.40 mV/);
    expect(by["ptbxl71-light-wander"]).toMatch(/light model/i);
  });
});

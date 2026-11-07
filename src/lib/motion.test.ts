import { describe, expect, it } from "vitest";
import { kitchenChipLabel, prefersReducedMotion } from "./motion";

const win = (matches: boolean) => ({ matchMedia: (query: string) => ({ matches: query.includes("reduce") ? matches : false }) });

describe("prefersReducedMotion", () => {
  it("is waar als de bezoeker verminderde beweging wil", () => {
    expect(prefersReducedMotion(win(true))).toBe(true);
  });

  it("is onwaar als er geen voorkeur is", () => {
    expect(prefersReducedMotion(win(false))).toBe(false);
  });

  it("kiest voor geen beweging als matchMedia ontbreekt of er geen venster is", () => {
    expect(prefersReducedMotion(undefined)).toBe(true);
    expect(prefersReducedMotion({})).toBe(true);
  });

  it("vraagt naar de juiste mediaquery", () => {
    const asked: string[] = [];
    prefersReducedMotion({ matchMedia: (q: string) => (asked.push(q), { matches: false }) });
    expect(asked).toEqual(["(prefers-reduced-motion: reduce)"]);
  });
});

describe("kitchenChipLabel", () => {
  it("noemt alleen Keuken zonder keuze", () => {
    expect(kitchenChipLabel(null)).toBe("Keuken");
  });

  it("noemt de gekozen keuken met een hoofdletter", () => {
    expect(kitchenChipLabel("italiaans")).toBe("Keuken: Italiaans");
  });
});

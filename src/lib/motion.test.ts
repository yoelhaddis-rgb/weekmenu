import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MOTION, easeOutCubic, kitchenChipLabel, motionCssVars, prefersReducedMotion, tween } from "./motion";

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

describe("MOTION tokens", () => {
  it("legt de waarden vast", () => {
    expect(MOTION).toEqual({
      ease: "cubic-bezier(0.22, 1, 0.36, 1)",
      riseMs: 640,
      riseDistancePx: 16,
      staggerMs: 100,
      fanMs: 450,
      fanStaggerMs: 60,
      fanDistancePx: 24,
      fanScale: 0.96,
      cardMs: 500,
      cardStaggerMs: 60,
      cardStaggerMax: 8,
      sheetMs: 550,
      scrimMs: 300,
      countMs: 700,
      transitionMs: 500,
      transitionFadeMs: 150,
      flipSec: 0.4,
      fadeSec: 0.25,
      fadeScale: 0.96,
      fadeDistancePx: 6,
      popSec: 0.3,
      popScale: 0.7,
      shakeSec: 0.3,
      shakePx: 6,
    });
  });

  it("houdt duur en stagger binnen de rustige band van A", () => {
    expect(MOTION.riseMs).toBeGreaterThanOrEqual(500);
    expect(MOTION.riseMs).toBeLessThanOrEqual(780);
    expect(MOTION.staggerMs).toBeGreaterThanOrEqual(60);
    expect(MOTION.staggerMs).toBeLessThanOrEqual(140);
  });

  it("geeft CSS alle tokens en de stylesheet gebruikt alleen bekende --m- variabelen", () => {
    const vars = motionCssVars();
    expect(vars["--m-ease"]).toBe(MOTION.ease);
    expect(vars["--m-sheet"]).toBe("550ms");
    const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
    const used = new Set([...css.matchAll(/var\((--m-[a-z-]+)/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) expect(Object.keys(vars)).toContain(name);
  });
});

describe("tween", () => {
  it("loopt van begin naar eind en blijft binnen de grenzen", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
    expect(tween(10, 20, 0)).toBe(10);
    expect(tween(10, 20, 1)).toBe(20);
    expect(tween(10, 20, 0.5)).toBeGreaterThan(15);
  });
});

describe("GSAP op het keuzescherm", () => {
  const picker = readFileSync(join(process.cwd(), "src", "app", "demo", "kies", "picker.tsx"), "utf8");

  it("gebruikt voor elke tween de tokens, geen eigen duur of veer", () => {
    expect(picker).not.toMatch(/duration:\s*[0-9.]/);
    expect(picker).not.toMatch(/ease:\s*"(?!none")/); // alleen GSAP_EASE (of "none" voor de lineaire schud)
    expect(picker).not.toMatch(/back\.|elastic|bounce/);
  });

  it("geeft CustomEase de getallen van MOTION.ease", () => {
    const gsapMotion = readFileSync(join(process.cwd(), "src", "lib", "gsap-motion.ts"), "utf8");
    expect(gsapMotion).toContain("CustomEase.create(GSAP_EASE, MOTION.ease");
    expect(MOTION.ease.replace(/^cubic-bezier\(|\)$/g, "").replace(/\s+/g, "")).toBe("0.22,1,0.36,1");
  });
});

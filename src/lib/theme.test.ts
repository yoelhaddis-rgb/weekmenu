import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
const darkMatch = /@media \(prefers-color-scheme: dark\)\s*\{([\s\S]*?)\n\}/.exec(css);
const darkCss = darkMatch?.[1] ?? "";
const lightCss = css.replace(darkMatch?.[0] ?? "", "");

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}
const light = tokens(lightCss);
const dark = { ...light, ...tokens(darkCss) };

/** [tekst, achtergrond, minimale verhouding]: 7 voor lopende tekst, 4,5 voor kleinere tekst en knoppen (WCAG AA). */
const PAIRS: [string, string, number][] = [
  ["ink", "paper", 7],
  ["ink", "card", 7],
  ["soft", "paper", 4.5],
  ["soft", "card", 4.5],
  ["terra", "paper", 4.5],
  ["terra", "card", 4.5],
  ["olive", "paper", 4.5],
  ["olive", "card", 4.5],
  ["on-terra", "terra", 4.5],
  ["on-ink", "ink", 7],
  ["on-mustard", "mustard", 4.5],
  ["on-terra", "terra-dark", 4.5],
  ["on-ink", "olive", 4.5],
  ["olive", "sage", 4.5],
  ["soft", "sage", 4.5],
];

/** Zoals `color-mix(in srgb, a p%, b)` in de CSS: per kanaal gemengd. */
function mix(a: string, b: string, p: number): string {
  const ch = (i: number) => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p));
  return `#${[1, 3, 5].map((i) => ch(i).toString(16).padStart(2, "0")).join("")}`;
}

describe("thema: kleurcontrast", () => {
  for (const [name, set] of [["licht", light], ["donker", dark]] as const) {
    it(`houdt gedempte tekst (opacity-70) en randen van knoppen leesbaar (${name})`, () => {
      for (const bg of ["paper", "card"]) {
        expect(contrastRatio(mix(set.ink, set[bg], 0.7), set[bg]), `${name}: ink 70% op ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      // border-soft/80 om een knop: randen van bedieningselementen vragen 3:1 (WCAG 1.4.11)
      expect(contrastRatio(mix(set.soft, set.paper, 0.8), set.paper), `${name}: knoprand`).toBeGreaterThanOrEqual(3);
    });

    it(`houdt tekst op het gekleurde meldingsblok (30% mosterd) leesbaar (${name})`, () => {
      expect(contrastRatio(set.ink, mix(set.mustard, set.card, 0.3)), `${name}: ink op mosterd/30`).toBeGreaterThanOrEqual(4.5);
    });

    it(`houdt de tekst in het aandachtsblokje leesbaar (${name})`, () => {
      // .notice: 26% mosterd over papier
      const background = mix(set.mustard, set.paper, 0.26);
      expect(contrastRatio(set.ink, background), `${name}: ink op ${background}`).toBeGreaterThanOrEqual(7);
    });
  }

  it("definieert alle kleuren die we gebruiken", () => {
    for (const name of ["paper", "card", "ink", "soft", "line", "terra", "olive", "mustard", "sage", "on-terra", "on-ink", "on-mustard"]) {
      expect(light[name], `licht ${name}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(dark[name], `donker ${name}`).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it("heeft in de donkere stand echt andere achtergronden", () => {
    expect(dark.paper).not.toBe(light.paper);
    expect(dark.ink).not.toBe(light.ink);
  });

  for (const [name, set] of [["licht", light], ["donker", dark]] as const) {
    it(`haalt in de ${name}e stand de minimale contrastverhoudingen`, () => {
      for (const [fg, bg, min] of PAIRS) {
        const ratio = contrastRatio(set[fg], set[bg]);
        expect(ratio, `${name}: ${fg} (${set[fg]}) op ${bg} (${set[bg]}) is ${ratio.toFixed(2)}, nodig ${min}`).toBeGreaterThanOrEqual(min);
      }
    });
  }
});

describe("thema: toegankelijkheid in de CSS", () => {
  it("heeft een zichtbare focusring met een kleur die op papier en op de donkere balk afsteekt", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--ink\)/);
    expect(css).toMatch(/\.on-bar[^{]*:focus-visible\s*\{[^}]*outline-color:\s*var\(--on-ink\)/);
  });

  it("laat gefocuste elementen niet onder de plakkende balken verdwijnen (scroll-padding)", () => {
    expect(css).toMatch(/scroll-padding-top/);
    expect(css).toMatch(/scroll-padding-bottom/);
  });

  it("respecteert verminderde beweging", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toMatch(/transition-duration:\s*0\.01ms/);
  });
});

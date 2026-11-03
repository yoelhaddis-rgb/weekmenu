import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
const [lightCss, darkCss = ""] = css.split("prefers-color-scheme: dark");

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
];

/** Zoals `color-mix(in srgb, a p%, b)` in de CSS: per kanaal gemengd. */
function mix(a: string, b: string, p: number): string {
  const ch = (i: number) => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p));
  return `#${[1, 3, 5].map((i) => ch(i).toString(16).padStart(2, "0")).join("")}`;
}

describe("thema: kleurcontrast", () => {
  for (const [name, set] of [["licht", light], ["donker", dark]] as const) {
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

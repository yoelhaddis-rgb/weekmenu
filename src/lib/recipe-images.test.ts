import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadRecipes } from "./data";
import { RECIPE_IMAGE_IDS, recipeImageUrl } from "./recipe-images";

const DIR = join(process.cwd(), "public", "recepten");

describe("receptafbeeldingen", () => {
  it("heeft voor elk genoemd recept een echt bestand", () => {
    for (const id of RECIPE_IMAGE_IDS) expect(existsSync(join(DIR, `${id}.webp`)), id).toBe(true);
  });

  it("noemt elk bestand in de map, zodat er geen afbeelding ongebruikt blijft", () => {
    const onDisk = readdirSync(DIR).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();
    expect([...RECIPE_IMAGE_IDS].sort()).toEqual(onDisk);
  });

  it("hoort bij bestaande recepten", () => {
    const known = new Set(loadRecipes().map((r) => r.id));
    for (const id of RECIPE_IMAGE_IDS) expect(known.has(id), id).toBe(true);
  });

  it("bevat echte WebP-bestanden, geen lege of verkeerde bestanden", () => {
    for (const id of RECIPE_IMAGE_IDS) {
      const bytes = readFileSync(join(DIR, `${id}.webp`));
      expect(bytes.length, id).toBeGreaterThan(5_000);
      expect(bytes.subarray(0, 4).toString("ascii"), id).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii"), id).toBe("WEBP");
    }
  });

  it("geeft het adres van een afbeelding, en null als die er niet is", () => {
    expect(recipeImageUrl("it-pasta-alla-norma")).toBe("/recepten/it-pasta-alla-norma.webp");
    expect(recipeImageUrl("gerecht-zonder-foto")).toBeNull();
    expect(recipeImageUrl("../../etc/passwd")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { preferenceFrom } from "./preference";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("preferenceFrom", () => {
  it("geeft 'verras me' bij de knop vrij, bij een onbekende knop en zonder knop", () => {
    expect(preferenceFrom(form({ mode: "vrij" }))).toEqual({ cuisines: [] });
    expect(preferenceFrom(form({ mode: "iets-anders" }))).toEqual({ cuisines: [] });
    expect(preferenceFrom(form({}))).toEqual({ cuisines: [] });
  });

  it("geeft één keuken als er een is gekozen, en 'de voordeligste' als de keuze leeg is", () => {
    expect(preferenceFrom(form({ mode: "een", cuisine: "grieks" }))).toEqual({ cuisines: ["grieks"] });
    expect(preferenceFrom(form({ mode: "een", cuisine: "" }))).toEqual({ cuisines: [], single: true });
    expect(preferenceFrom(form({ mode: "een" }))).toEqual({ cuisines: [], single: true });
  });

  it("geeft twee keukens uit de twee keuzelijsten, in volgorde", () => {
    expect(preferenceFrom(form({ mode: "twee", cuisineA: "grieks", cuisineB: "turks" }))).toEqual({
      cuisines: ["grieks", "turks"],
    });
  });

  it("negeert de keuzelijsten van de andere knoppen", () => {
    expect(preferenceFrom(form({ mode: "vrij", cuisine: "grieks", cuisineA: "a", cuisineB: "b" }))).toEqual({ cuisines: [] });
    expect(preferenceFrom(form({ mode: "een", cuisine: "grieks", cuisineA: "a", cuisineB: "b" }))).toEqual({
      cuisines: ["grieks"],
    });
  });

  it("kapt absurd lange waarden af", () => {
    const [cuisine] = preferenceFrom(form({ mode: "een", cuisine: "x".repeat(500) })).cuisines;
    expect(cuisine.length).toBeLessThanOrEqual(40);
  });
});

import { describe, expect, it } from "vitest";
import type { Recipe } from "./algorithm/types";
import { DEFAULT_PERSONS, MAX_PERSONS, MIN_PERSONS, parsePersons, scaleRecipe } from "./persons";

const recipe: Recipe = {
  id: "r",
  naam: "Test",
  keuken: "testland",
  vegetarisch: true,
  ingredienten: [
    { id: "pasta", hoeveelheid: 250 },
    { id: "ei", hoeveelheid: 1 },
    { id: "blik", hoeveelheid: 0.5 },
  ],
  beschrijving: "Uitleg",
  tijd: 30,
  stappen: ["Kook.", "Eet."],
};

describe("parsePersons", () => {
  it("gebruikt 2 personen zonder of met een ongeldige waarde", () => {
    for (const bad of [undefined, "", "0", "7", "-1", "2.5", "abc", "3abc", "1e1", "__proto__", " 3"]) {
      expect(parsePersons(bad), String(bad)).toBe(DEFAULT_PERSONS);
    }
  });

  it("neemt een geheel getal van 1 tot 6 over", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => parsePersons(String(n)))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(MIN_PERSONS).toBe(1);
    expect(MAX_PERSONS).toBe(6);
  });

  it("neemt bij meerdere waarden de eerste", () => {
    expect(parsePersons(["4", "2"])).toBe(4);
  });
});

describe("scaleRecipe", () => {
  it("laat een recept voor 2 personen ongewijzigd", () => {
    expect(scaleRecipe(recipe, 2)).toEqual(recipe);
  });

  it("verdubbelt de hoeveelheden voor 4 personen en halveert ze voor 1", () => {
    expect(scaleRecipe(recipe, 4).ingredienten).toEqual([
      { id: "pasta", hoeveelheid: 500 },
      { id: "ei", hoeveelheid: 2 },
      { id: "blik", hoeveelheid: 1 },
    ]);
    expect(scaleRecipe(recipe, 1).ingredienten).toEqual([
      { id: "pasta", hoeveelheid: 125 },
      { id: "ei", hoeveelheid: 0.5 },
      { id: "blik", hoeveelheid: 0.25 },
    ]);
  });

  it("schaalt lineair voor 3 personen en rondt af op twee decimalen", () => {
    expect(scaleRecipe(recipe, 3).ingredienten.map((i) => i.hoeveelheid)).toEqual([375, 1.5, 0.75]);
    const odd: Recipe = { ...recipe, ingredienten: [{ id: "x", hoeveelheid: 0.35 }] };
    expect(scaleRecipe(odd, 5).ingredienten[0].hoeveelheid).toBe(0.88);
  });

  it("houdt de rest van het recept gelijk en past het origineel niet aan", () => {
    const copy = structuredClone(recipe);
    const scaled = scaleRecipe(recipe, 4);
    expect(scaled).toMatchObject({ id: "r", naam: "Test", keuken: "testland", vegetarisch: true, beschrijving: "Uitleg", tijd: 30, stappen: ["Kook.", "Eet."] });
    expect(recipe).toEqual(copy);
  });
});

import { describe, expect, it } from "vitest";
import type { BasketLine, Ingredient } from "./algorithm/types";
import { loadRecipes } from "./data";
import { getDemoMenu } from "./demo";
import { extraCost, leftovers, parsePickedIds, priceOwnPick, SHELF_NOTE } from "./pick";

const TODAY = "2026-10-06";
const recipes = loadRecipes();
const IDS = recipes.map((r) => r.id);

describe("parsePickedIds", () => {
  it("geeft niets terug zonder keuze", () => {
    expect(parsePickedIds(undefined, IDS)).toEqual([]);
    expect(parsePickedIds("", IDS)).toEqual([]);
  });

  it("neemt een enkele of meerdere bekende recepten over, in de volgorde van de aanvraag", () => {
    expect(parsePickedIds(IDS[3], IDS)).toEqual([IDS[3]]);
    expect(parsePickedIds([IDS[5], IDS[1], IDS[9]], IDS)).toEqual([IDS[5], IDS[1], IDS[9]]);
  });

  it("laat onbekende recepten en dubbelen vallen", () => {
    expect(parsePickedIds([IDS[0], "bestaat-niet", IDS[0], IDS[1]], IDS)).toEqual([IDS[0], IDS[1]]);
  });

  it("houdt er hoogstens zes over", () => {
    expect(parsePickedIds(IDS.slice(0, 10), IDS)).toEqual(IDS.slice(0, 6));
  });

  it("negeert verdachte waarden zoals prototype-namen", () => {
    expect(parsePickedIds(["__proto__", "constructor", "toString"], IDS)).toEqual([]);
  });
});

describe("extraCost", () => {
  it("is het verschil in euro, afgerond op centen", () => {
    expect(extraCost(10, 9.2)).toBe(0.8);
    expect(extraCost(23.456, 20.1)).toBe(3.36);
  });

  it("is nul als de eigen keuze even duur of goedkoper is", () => {
    expect(extraCost(9, 9)).toBe(0);
    expect(extraCost(8.5, 9)).toBe(0);
  });
});

describe("priceOwnPick", () => {
  it("geeft niets bij minder dan twee recepten", () => {
    expect(priceOwnPick([], TODAY)).toBeNull();
    expect(priceOwnPick([IDS[0]], TODAY)).toBeNull();
  });

  it("prijst precies de gekozen recepten, met een prijs per portie voor twee personen", () => {
    const ids = [IDS[0], IDS[10], IDS[20]];
    const result = priceOwnPick(ids, TODAY)!;
    expect(result.pick.recipeIds.slice().sort()).toEqual(ids.slice().sort());
    expect(result.pick.cost).toBeGreaterThan(0);
    expect(result.pick.perPortion).toBeCloseTo(result.pick.cost / 6, 1);
  });

  it("vergelijkt met de voordeligste mix met hetzelfde aantal recepten", () => {
    for (const n of [2, 3, 4]) {
      const ids = IDS.slice(0, n);
      const result = priceOwnPick(ids, TODAY)!;
      const best = getDemoMenu([], TODAY, n)!.options[0];
      expect(result.cheapest.recipeIds).toEqual(best.recipeIds);
      expect(result.cheapest.cost).toBe(best.cost);
    }
  });

  it("rekent geen meerprijs als je precies de voordeligste mix koos", () => {
    const best = getDemoMenu([], TODAY, 3)!.options[0];
    const result = priceOwnPick(best.recipeIds, TODAY)!;
    expect(result.extra).toBe(0);
  });

  it("toont de meerprijs als verschil in centen en nooit negatief", () => {
    for (let start = 0; start < 40; start += 7) {
      const ids = [IDS[start], IDS[start + 5], IDS[start + 9]];
      const result = priceOwnPick(ids, TODAY)!;
      const expected = Math.max(0, Math.round((result.pick.cost - result.cheapest.cost) * 100) / 100);
      expect(result.extra, ids.join()).toBe(expected);
      expect(result.extra).toBeGreaterThanOrEqual(0);
    }
  });

  it("vindt minstens één eigen keuze die duurder uitvalt dan de voordeligste mix", () => {
    const extras = [0, 7, 14, 21, 28, 35, 42].map((s) => priceOwnPick([IDS[s], IDS[s + 5], IDS[s + 9]], TODAY)!.extra);
    expect(extras.some((e) => e > 0)).toBe(true);
  });

  it("geeft een keuze van zes recepten ook terug", () => {
    const result = priceOwnPick(IDS.slice(0, 6), TODAY)!;
    expect(result.pick.recipeIds).toHaveLength(6);
    expect(result.cheapest.recipeIds).toHaveLength(6);
  });
});

const ingredients: Record<string, Ingredient> = {
  room: { naam: "Kookroom", type: "bepalend", houdbaarheid: "vers", eenheid: "ml" },
  ui: { naam: "Ui", type: "staple", houdbaarheid: "koelkast", eenheid: "stuk" },
  bonen: { naam: "Kidneybonen (blik)", type: "staple", houdbaarheid: "droog", eenheid: "blik" },
  rijst: { naam: "Rijst", type: "staple", houdbaarheid: "droog", eenheid: "g" },
};

const line = (ingredientId: string, waste: number): BasketLine => ({
  ingredientId,
  need: 1,
  substituted: false,
  plan: { packs: [], cost: 1, waste },
});

describe("leftovers", () => {
  it("laat regels zonder overschot weg", () => {
    expect(leftovers([line("room", 0), line("ui", 0)], ingredients)).toEqual([]);
  });

  it("negeert afrondingsruis in het overschot", () => {
    expect(leftovers([line("room", 1e-12)], ingredients)).toEqual([]);
  });

  it("noemt per ingrediënt wat overblijft, met leesbare naam en hoeveelheid", () => {
    expect(leftovers([line("room", 150), line("bonen", 0.5), line("ui", 2)], ingredients)).toEqual([
      { ingredientId: "room", naam: "kookroom", tekst: "150 ml kookroom", houdbaarheid: "vers" },
      { ingredientId: "ui", naam: "ui", tekst: "2 ui", houdbaarheid: "koelkast" },
      { ingredientId: "bonen", naam: "kidneybonen", tekst: "0,5 blik kidneybonen", houdbaarheid: "droog" },
    ]);
  });

  it("zet vers eerst, dan koelkast, dan droog", () => {
    const order = leftovers([line("rijst", 400), line("ui", 1), line("room", 100)], ingredients).map((l) => l.houdbaarheid);
    expect(order).toEqual(["vers", "koelkast", "droog"]);
  });

  it("telt dubbele regels voor hetzelfde ingrediënt bij elkaar op", () => {
    const result = leftovers([line("rijst", 400), line("rijst", 100)], ingredients);
    expect(result).toHaveLength(1);
    expect(result[0].tekst).toBe("500 g rijst");
  });

  it("slaat een onbekend ingrediënt over in plaats van te falen", () => {
    expect(leftovers([line("onbekend", 5)], ingredients)).toEqual([]);
  });

  it("heeft voor elke houdbaarheid een bewaarnotitie", () => {
    expect(Object.keys(SHELF_NOTE).sort()).toEqual(["droog", "koelkast", "vers"]);
    for (const note of Object.values(SHELF_NOTE)) expect(note.length).toBeGreaterThan(5);
  });
});

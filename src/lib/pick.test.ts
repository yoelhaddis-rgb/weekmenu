import { describe, expect, it } from "vitest";
import type { BasketLine, Ingredient } from "./algorithm/types";
import { loadIngredients, loadRecipes, snapshotInfo } from "./data";
import { getDemoMenu } from "./demo";
import { extraCost, leftovers, parsePickedIds, priceOwnPick, priceSummary, recipePriceDate, selectionPriceDate, SHELF_NOTE } from "./pick";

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

  it("vergelijkt met een mix met evenveel recepten uit hoogstens twee keukens", () => {
    for (const n of [2, 3, 4]) {
      const result = priceOwnPick(IDS.slice(0, n), TODAY)!;
      const ids = result.cheapest.recipeIds;
      expect(ids, `n=${n}`).toHaveLength(n);
      expect(new Set(ids).size).toBe(n);
      expect(new Set(ids.map((id) => recipes.find((r) => r.id === id)!.keuken)).size).toBeLessThanOrEqual(2);
    }
  });

  it("rekent geen meerprijs als je precies de voordeligste mix koos", () => {
    const best = getDemoMenu([], TODAY, 3)!.options[0];
    expect(priceOwnPick(best.recipeIds, TODAY)!.extra).toBe(0);
  });

  it("geeft een meerprijs die klopt met de twee mandjes en nooit negatief is", () => {
    const result = priceOwnPick([IDS[0], IDS[14], IDS[30]], TODAY)!;
    expect(result.extra).toBe(extraCost(result.pick.cost, result.cheapest.cost));
    expect(result.extra).toBeGreaterThanOrEqual(0);
  });

  it("telt de keukens van de eigen keuze", () => {
    const byKitchen = (k: string) => recipes.filter((r) => r.keuken === k).map((r) => r.id);
    const kitchens = [...new Set(recipes.map((r) => r.keuken))];
    const one = byKitchen(kitchens[0]).slice(0, 3);
    expect(priceOwnPick(one, TODAY)!.keukens).toBe(1);
    const three = kitchens.slice(0, 3).map((k) => byKitchen(k)[0]);
    expect(priceOwnPick(three, TODAY)!.keukens).toBe(3);
  });

  it("geeft niets bij meer dan zes recepten", () => {
    expect(priceOwnPick(IDS.slice(0, 7), TODAY)).toBeNull();
  });

  it("geeft niets bij dubbele recepten, want dan klopt het aantal niet", () => {
    expect(priceOwnPick([IDS[0], IDS[0]], TODAY)).toBeNull();
    expect(priceOwnPick([IDS[0], IDS[1], IDS[0]], TODAY)).toBeNull();
  });

  it("geeft niets bij een onbekend recept in plaats van te falen", () => {
    expect(priceOwnPick([IDS[0], "bestaat-niet"], TODAY)).toBeNull();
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

  it("heeft voor elke houdbaarheid een bewaarnotitie zonder vaste termijn of instructie", () => {
    expect(Object.keys(SHELF_NOTE).sort()).toEqual(["droog", "koelkast", "vers"]);
    for (const note of Object.values(SHELF_NOTE)) {
      expect(note.length).toBeGreaterThan(5);
      expect(note).not.toMatch(/\d|week|dag|maand|bewaar/i);
    }
  });

  it("stopt met lezen na zes bekende recepten, ook bij een gigantische lijst", () => {
    const huge = Array.from({ length: 100_000 }, (_, i) => IDS[i % IDS.length]);
    expect(parsePickedIds(huge, IDS)).toHaveLength(6);
  });
});

describe("priceSummary", () => {
  it("geeft niets zonder gerechten", () => {
    expect(priceSummary([], TODAY)).toBeNull();
  });

  it("geeft ook voor één gerecht een prijs, voor 2 personen", () => {
    const one = priceSummary([IDS[0]], TODAY)!;
    expect(one.count).toBe(1);
    expect(one.cost).toBeGreaterThan(0);
    expect(one.perPortion).toBeCloseTo(one.cost / 2, 1);
  });

  it("komt bij 2 tot 6 gerechten overeen met het mandje van de eigen keuze", () => {
    for (const n of [2, 3, 5, 6]) {
      const ids = IDS.slice(0, n);
      const summary = priceSummary(ids, TODAY)!;
      expect(summary.count).toBe(n);
      expect(summary.cost).toBe(priceOwnPick(ids, TODAY)!.pick.cost);
      expect(summary.perPortion).toBeCloseTo(summary.cost / (n * 2), 1);
    }
  });

  it("geeft niets bij meer dan zes, dubbele of onbekende gerechten", () => {
    expect(priceSummary(IDS.slice(0, 7), TODAY)).toBeNull();
    expect(priceSummary([IDS[0], IDS[0]], TODAY)).toBeNull();
    expect(priceSummary([IDS[0], "bestaat-niet"], TODAY)).toBeNull();
  });
});

describe("aantal personen", () => {
  it("rekent het mandje voor meer personen hoger uit, maar minder dan dubbel bij twee keer zoveel", () => {
    const ids = IDS.slice(0, 3);
    const two = priceOwnPick(ids, TODAY, 2)!.pick.cost;
    const four = priceOwnPick(ids, TODAY, 4)!.pick.cost;
    const six = priceOwnPick(ids, TODAY, 6)!.pick.cost;
    expect(four).toBeGreaterThan(two);
    expect(six).toBeGreaterThanOrEqual(four);
    expect(four).toBeLessThanOrEqual(two * 2 + 0.01);
  });

  it("deelt de prijs per portie door recepten maal personen", () => {
    const ids = IDS.slice(0, 3);
    const pick = priceOwnPick(ids, TODAY, 4)!.pick;
    expect(pick.perPortion).toBeCloseTo(pick.cost / (3 * 4), 1);
  });

  it("is zonder aantal gelijk aan 2 personen", () => {
    const ids = IDS.slice(0, 3);
    expect(priceOwnPick(ids, TODAY)!.pick.cost).toBe(priceOwnPick(ids, TODAY, 2)!.pick.cost);
  });

  it("vergelijkt met de voordeligste mix voor hetzelfde aantal personen", () => {
    const four = priceOwnPick(IDS.slice(0, 3), TODAY, 4)!;
    expect(four.cheapest.perPortion).toBeCloseTo(four.cheapest.cost / (3 * 4), 1);
  });

  it("geeft bij de prijsopgave het aantal personen mee", () => {
    const ids = IDS.slice(0, 2);
    const two = priceSummary(ids, TODAY, 2)!;
    const four = priceSummary(ids, TODAY, 4)!;
    expect(four.cost).toBeGreaterThan(two.cost);
    expect(four.perPortion).toBeCloseTo(four.cost / (2 * 4), 1);
    expect(priceSummary(ids, TODAY)!.cost).toBe(two.cost);
  });

  it("is per portie duurder bij 1 persoon dan bij 4, omdat je hele verpakkingen koopt", () => {
    for (const ids of [IDS.slice(0, 2), IDS.slice(10, 13)]) {
      const one = priceOwnPick(ids, TODAY, 1)!.pick.perPortion;
      const four = priceOwnPick(ids, TODAY, 4)!.pick.perPortion;
      expect(one, ids.join()).toBeGreaterThan(four);
    }
  });

  it("laat bij 1 persoon overblijfsels zien die in het geschaalde mandje horen", () => {
    const pick = priceOwnPick(IDS.slice(0, 2), TODAY, 1)!.pick;
    const left = leftovers(pick.basket.lines, loadIngredients());
    expect(left.length).toBeGreaterThan(0);
    for (const item of left) expect(item.tekst).toMatch(/\d/);
  });
});

describe("priceOwnPick met dieet", () => {
  it("weigert een keuze met een vleesrecept bij pescotarisch", () => {
    const ingredients = loadIngredients();
    const meat = recipes.find((r) => r.ingredienten.some((l) => ingredients[l.id].categorie === "vlees"))!;
    const other = recipes.find((r) => r.id !== meat.id && r.ingredienten.every((l) => ingredients[l.id].categorie === "overig"))!;
    expect(priceOwnPick([meat.id, other.id], TODAY, 2, "pescotarisch")).toBeNull();
    expect(priceOwnPick([meat.id, other.id], TODAY, 2)).not.toBeNull();
  });
});

describe("prijsdatum van een keuze", () => {
  const [a, b, c] = loadRecipes().map((r) => r.id);

  it("is de datum van het mandje van de huidige keuze, en zonder keuze die van de catalogus", () => {
    expect(priceSummary([a, b])!.priceDate).toBe(snapshotInfo().datum);
    expect(selectionPriceDate([a, b], 2)).toBe(priceSummary([a, b])!.priceDate);
    expect(selectionPriceDate([], 2)).toBe(snapshotInfo().datum);
  });

  it("geldt voor een recept als de oudste datum van de mandjes die de receptpagina toont", () => {
    expect(recipePriceDate(a, [b], [c], 2)).toBe(snapshotInfo().datum);
  });
});

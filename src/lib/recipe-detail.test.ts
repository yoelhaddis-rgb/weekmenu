import { describe, expect, it } from "vitest";
import type { Ingredient, Recipe } from "./algorithm/types";
import { loadRecipes } from "./data";
import {
  marginalCost,
  pairSavings,
  pickHref,
  parseRecipeId,
  recipeAloneCost,
  sharedIngredients,
} from "./recipe-detail";

const TODAY = "2026-10-06";
const recipes = loadRecipes();
const IDS = recipes.map((r) => r.id);
const round2 = (n: number) => Math.round(n * 100) / 100;

describe("parseRecipeId", () => {
  it("geeft null zonder of met een onbekend id", () => {
    expect(parseRecipeId(undefined, IDS)).toBeNull();
    expect(parseRecipeId("", IDS)).toBeNull();
    expect(parseRecipeId("bestaat-niet", IDS)).toBeNull();
  });

  it("neemt een bekend id over", () => {
    expect(parseRecipeId(IDS[4], IDS)).toBe(IDS[4]);
  });

  it("neemt bij meerdere waarden de eerste", () => {
    expect(parseRecipeId([IDS[2], IDS[3]], IDS)).toBe(IDS[2]);
  });

  it("negeert prototype-namen", () => {
    expect(parseRecipeId("__proto__", IDS)).toBeNull();
    expect(parseRecipeId("constructor", IDS)).toBeNull();
  });
});

describe("recipeAloneCost", () => {
  it("geeft de kosten van het mandje voor alleen dit gerecht", () => {
    for (const id of [IDS[0], IDS[20], IDS[40]]) {
      const cost = recipeAloneCost(id, TODAY)!;
      expect(cost, id).toBeGreaterThan(0);
      expect(cost).toBe(round2(cost));
    }
  });

  it("geeft null voor een onbekend recept", () => {
    expect(recipeAloneCost("bestaat-niet", TODAY)).toBeNull();
  });
});

describe("marginalCost", () => {
  it("is zonder andere keuzes gelijk aan de kosten alleen", () => {
    expect(marginalCost(IDS[5], [], TODAY)).toBe(recipeAloneCost(IDS[5], TODAY));
  });

  it("is nooit negatief en nooit meer dan het gerecht alleen kost", () => {
    for (let a = 0; a < 40; a += 6) {
      const id = IDS[a];
      const selection = [IDS[a + 3], IDS[a + 7]];
      const marginal = marginalCost(id, selection, TODAY)!;
      expect(marginal, id).toBeGreaterThanOrEqual(0);
      expect(marginal, id).toBeLessThanOrEqual(recipeAloneCost(id, TODAY)! + 0.005);
    }
  });

  it("is lager dan alleen als je verpakkingen deelt met een ander gerecht", () => {
    const cheaper = recipes.some((r) => {
      const other = recipes.find((x) => x.id !== r.id && x.keuken === r.keuken)!;
      return marginalCost(r.id, [other.id], TODAY)! < recipeAloneCost(r.id, TODAY)! - 0.005;
    });
    expect(cheaper).toBe(true);
  });

  it("negeert het gerecht zelf, dubbelen en onbekende ids in de keuze", () => {
    const base = marginalCost(IDS[1], [IDS[2]], TODAY);
    expect(marginalCost(IDS[1], [IDS[1], IDS[2], IDS[2], "bestaat-niet"], TODAY)).toBe(base);
  });

  it("geeft null voor een onbekend recept", () => {
    expect(marginalCost("bestaat-niet", [IDS[0]], TODAY)).toBeNull();
  });
});

describe("pairSavings", () => {
  it("noemt hoogstens drie gerechten, het meeste voordeel eerst, nooit het gerecht zelf", () => {
    for (const id of [IDS[0], IDS[11], IDS[30]]) {
      const list = pairSavings(id, TODAY);
      expect(list.length).toBeLessThanOrEqual(3);
      expect(list.map((x) => x.saving)).toEqual([...list.map((x) => x.saving)].sort((a, b) => b - a));
      for (const item of list) {
        expect(item.recipeId).not.toBe(id);
        expect(IDS).toContain(item.recipeId);
      }
    }
  });

  it("noemt alleen gerechten die minstens 50 cent schelen", () => {
    for (const id of IDS.slice(0, 12)) {
      for (const item of pairSavings(id, TODAY)) expect(item.saving).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("rekent het voordeel als het verschil tussen alleen en samen", () => {
    const withSaving = IDS.map((id) => ({ id, list: pairSavings(id, TODAY) })).find((x) => x.list.length > 0)!;
    for (const item of withSaving.list) {
      const expected = round2(recipeAloneCost(item.recipeId, TODAY)! - marginalCost(item.recipeId, [withSaving.id], TODAY)!);
      expect(item.saving).toBe(expected);
    }
  });

  it("zet het gerecht met het meeste voordeel bovenaan", () => {
    for (const id of [IDS[0], IDS[11], IDS[30]]) {
      const all = pairSavings(id, TODAY, IDS.length);
      expect(pairSavings(id, TODAY, 1)[0].saving, id).toBe(Math.max(...all.map((x) => x.saving)));
    }
  });

  it("laat gerechten zonder gedeelde verpakking weg", () => {
    const counts = IDS.map((id) => pairSavings(id, TODAY, IDS.length).length);
    expect(counts.some((n) => n < IDS.length - 1)).toBe(true);
    for (const id of IDS.slice(0, 6)) {
      for (const item of pairSavings(id, TODAY, IDS.length)) expect(item.saving).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("vindt voor minstens één gerecht een goede combinatie", () => {
    expect(IDS.some((id) => pairSavings(id, TODAY).length > 0)).toBe(true);
  });

  it("geeft niets voor een onbekend recept", () => {
    expect(pairSavings("bestaat-niet", TODAY)).toEqual([]);
  });

  it("laat uitgesloten gerechten weg en vult aan met de volgende beste", () => {
    const id = IDS.find((x) => pairSavings(x, TODAY, 10).length >= 5)!;
    expect(id, "een recept met minstens 5 passende gerechten").toBeDefined();
    const top = pairSavings(id, TODAY, 3).map((x) => x.recipeId);
    const without = pairSavings(id, TODAY, 3, [top[0], top[1]]);
    expect(without).toHaveLength(3);
    for (const item of without) expect([top[0], top[1]]).not.toContain(item.recipeId);
    expect(without[0].saving).toBeLessThanOrEqual(pairSavings(id, TODAY, 3)[0].saving);
  });
});

const ingredients: Record<string, Ingredient> = {
  room: { naam: "Kookroom", type: "bepalend", houdbaarheid: "vers", eenheid: "ml" },
  ui: { naam: "Ui", type: "staple", houdbaarheid: "koelkast", eenheid: "stuk" },
  bonen: { naam: "Kidneybonen (blik)", type: "staple", houdbaarheid: "droog", eenheid: "blik" },
};
const recipe = (id: string, ...ingredientIds: string[]): Recipe => ({
  id,
  naam: id,
  keuken: "test",
  vegetarisch: false,
  ingredienten: ingredientIds.map((i) => ({ id: i, hoeveelheid: 1 })),
});

describe("sharedIngredients", () => {
  it("noemt wat dit gerecht deelt met de gekozen gerechten, met leesbare namen", () => {
    const mine = recipe("a", "room", "ui", "bonen");
    const others = [recipe("b", "ui"), recipe("c", "bonen", "ui")];
    expect(sharedIngredients(mine, others, ingredients)).toEqual(["ui", "kidneybonen"]);
  });

  it("geeft niets zonder overlap of zonder andere gerechten", () => {
    expect(sharedIngredients(recipe("a", "room"), [recipe("b", "ui")], ingredients)).toEqual([]);
    expect(sharedIngredients(recipe("a", "room"), [], ingredients)).toEqual([]);
  });

  it("slaat een onbekend ingrediënt over", () => {
    expect(sharedIngredients(recipe("a", "onbekend"), [recipe("b", "onbekend")], ingredients)).toEqual([]);
  });

  it("laat een toevoeging tussen haakjes weg, ook als die geen eenheid is", () => {
    const withNote: Record<string, Ingredient> = {
      basilicum: { naam: "Basilicum (vers)", type: "staple", houdbaarheid: "vers", eenheid: "g" },
    };
    expect(sharedIngredients(recipe("a", "basilicum"), [recipe("b", "basilicum")], withNote)).toEqual(["basilicum"]);
  });

  it("telt het gerecht zelf niet mee als het in de lijst staat", () => {
    const mine = recipe("a", "ui");
    expect(sharedIngredients(mine, [mine], ingredients)).toEqual([]);
  });
});

describe("pickHref", () => {
  it("geeft het pad zelf zonder keuze", () => {
    expect(pickHref("/demo/kies", [])).toBe("/demo/kies");
  });

  it("zet de gekozen recepten als r-parameters achter het pad, in volgorde", () => {
    expect(pickHref("/demo/kies", ["a", "b"])).toBe("/demo/kies?r=a&r=b");
    expect(pickHref("/demo/recept/x", ["c"])).toBe("/demo/recept/x?r=c");
  });

  it("codeert bijzondere tekens, zodat een id geen extra parameter kan inbrengen", () => {
    expect(pickHref("/demo/kies", ["a&b=c", "d e"])).toBe("/demo/kies?r=a%26b%3Dc&r=d%20e");
  });
});

describe("aantal personen in de recept-berekeningen", () => {
  it("rekent de kosten alleen voor meer personen hoger uit", () => {
    const id = IDS[0];
    expect(recipeAloneCost(id, TODAY, 4)!).toBeGreaterThan(recipeAloneCost(id, TODAY, 2)!);
    expect(recipeAloneCost(id, TODAY)!).toBe(recipeAloneCost(id, TODAY, 2)!);
  });

  it("houdt de uitkomsten per aantal personen uit elkaar (geen gedeelde cache)", () => {
    const id = IDS[3];
    const four = recipeAloneCost(id, TODAY, 4)!;
    const two = recipeAloneCost(id, TODAY, 2)!;
    expect(recipeAloneCost(id, TODAY, 4)).toBe(four);
    expect(two).not.toBe(four);
  });

  it("neemt het aantal personen mee in de extra kosten en de passende gerechten", () => {
    const id = IDS[0];
    const marginal4 = marginalCost(id, [IDS[2]], TODAY, 4)!;
    expect(marginal4).toBeGreaterThanOrEqual(0);
    expect(marginal4).toBeLessThanOrEqual(recipeAloneCost(id, TODAY, 4)! + 0.005);
    const pairs4 = pairSavings(id, TODAY, 3, [], 4);
    expect(pairs4.length).toBeLessThanOrEqual(3);
    for (const p of pairs4) expect(p.saving).toBeGreaterThanOrEqual(0.5);
  });
});

describe("pickHref met aantal personen", () => {
  it("laat de standaard van 2 personen weg uit de URL", () => {
    expect(pickHref("/demo/kies", ["a"], 2)).toBe("/demo/kies?r=a");
    expect(pickHref("/demo/kies", [], 2)).toBe("/demo/kies");
  });

  it("zet een ander aantal erachter, ook zonder gerechten", () => {
    expect(pickHref("/demo/kies", ["a", "b"], 4)).toBe("/demo/kies?r=a&r=b&p=4");
    expect(pickHref("/demo/kies", [], 3)).toBe("/demo/kies?p=3");
  });
});

describe("pairSavings met dieet", () => {
  it("stelt bij pescotarisch geen vleesrecept voor", async () => {
    const { loadIngredients } = await import("./data");
    const { allowsRecipe } = await import("./diet");
    const ingredients = loadIngredients();
    const all = loadRecipes();
    const ok = all.filter((r) => allowsRecipe(r, ingredients, "pescotarisch"));
    const base = ok[0].id;
    const list = pairSavings(base, TODAY, IDS.length, [], 2, "pescotarisch");
    for (const p of list) expect(ok.map((r) => r.id), p.recipeId).toContain(p.recipeId);
    expect(pairSavings(base, TODAY, IDS.length).length).toBeGreaterThan(list.length);
  });
});

import { describe, expect, it } from "vitest";
import { loadRecipes } from "./data";
import { priceSummary } from "./pick";
import { pickKitchen, replaceAt, swapHref, swapOptions } from "./swap";

const TODAY = "2026-10-06";
const recipes = loadRecipes();
const IDS = recipes.map((r) => r.id);
const round2 = (n: number) => Math.round(n * 100) / 100;
const current = [IDS[0], IDS[10], IDS[20]];

describe("swapOptions", () => {
  it("geeft null bij een ongeldige vraag", () => {
    expect(swapOptions([IDS[0], IDS[0], IDS[1]], IDS[0], TODAY)).toBeNull();
    expect(swapOptions(current, "bestaat-niet", TODAY)).toBeNull();
    expect(swapOptions(current, IDS[30], TODAY)).toBeNull(); // te vervangen gerecht zit niet in de keuze
    expect(swapOptions([IDS[0]], IDS[0], TODAY)).toBeNull(); // een keuze van één gerecht is geen menu
    expect(swapOptions(current, IDS[0], TODAY, 9)).toBeNull();
  });

  it("biedt elk ander gerecht aan en niet de gerechten die al in de keuze zitten", () => {
    const result = swapOptions(current, IDS[10], TODAY)!;
    const offered = result.options.map((o) => o.recipeId);
    expect(offered).toHaveLength(IDS.length - current.length);
    for (const id of current) expect(offered).not.toContain(id);
    expect(new Set(offered).size).toBe(offered.length);
  });

  it("rekent het verschil uit met het mandje van de nieuwe keuze, niet met de prijs van het gerecht alleen", () => {
    const result = swapOptions(current, IDS[10], TODAY)!;
    const base = priceSummary(current, TODAY)!.cost;
    expect(result.currentCost).toBe(base);
    for (const option of result.options.slice(0, 6)) {
      const swapped = current.map((id) => (id === IDS[10] ? option.recipeId : id));
      const cost = priceSummary(swapped, TODAY)!.cost;
      expect(option.cost).toBe(cost);
      expect(option.delta).toBe(round2(cost - base));
    }
  });

  it("zet het goedkoopste alternatief bovenaan", () => {
    const deltas = swapOptions(current, IDS[10], TODAY)!.options.map((o) => o.delta);
    expect(deltas).toEqual([...deltas].sort((a, b) => a - b));
  });

  it("rekent mee voor het gekozen aantal personen", () => {
    const four = swapOptions(current, IDS[10], TODAY, 4)!;
    expect(four.currentCost).toBe(priceSummary(current, TODAY, 4)!.cost);
    expect(four.currentCost).toBeGreaterThan(swapOptions(current, IDS[10], TODAY)!.currentCost);
  });
});

describe("swapHref", () => {
  it("zet de keuze, het te vervangen gerecht en de keuken in de link", () => {
    expect(swapHref(current, IDS[10], 2, { kitchen: "turks" })).toBe(
      `/demo/wissel?r=${IDS[0]}&r=${IDS[10]}&r=${IDS[20]}&v=${IDS[10]}&k=turks`,
    );
  });

  it("laat het aantal personen weg bij 2 en zet het erin bij een ander aantal", () => {
    expect(swapHref(current, IDS[10], 2)).not.toContain("p=");
    expect(swapHref(current, IDS[10], 4)).toContain("&p=4");
    expect(swapHref(current, IDS[10], 4)).not.toContain("k=");
  });
});

describe("replaceAt", () => {
  it("zet het nieuwe gerecht op de plek van het oude en laat de rest staan", () => {
    expect(replaceAt(["a", "b", "c"], "b", "x")).toEqual(["a", "x", "c"]);
    expect(replaceAt(["a", "b", "c"], "a", "x")).toEqual(["x", "b", "c"]);
    expect(replaceAt(["a", "b", "c"], "c", "x")).toEqual(["a", "b", "x"]);
  });

  it("verandert de invoer niet", () => {
    const ids = ["a", "b"];
    replaceAt(ids, "a", "x");
    expect(ids).toEqual(["a", "b"]);
  });
});

describe("pickKitchen", () => {
  const kitchens = ["grieks", "turks"];
  it("neemt een aangeboden keuken over", () => {
    expect(pickKitchen("turks", kitchens)).toBe("turks");
    expect(pickKitchen(["grieks", "turks"], kitchens)).toBe("grieks");
  });

  it("geeft undefined bij niets, een onbekende keuken of een lege waarde", () => {
    expect(pickKitchen(undefined, kitchens)).toBeUndefined();
    expect(pickKitchen("bestaat-niet", kitchens)).toBeUndefined();
    expect(pickKitchen("", kitchens)).toBeUndefined();
    expect(pickKitchen([], kitchens)).toBeUndefined();
  });
});

describe("swapOptions: richting en volgorde", () => {
  it("heeft een goedkoper alternatief met een negatief teken bovenaan en een duurder onderaan", () => {
    const { options } = swapOptions(current, IDS[10], TODAY)!;
    expect(options[0].delta).toBeLessThanOrEqual(options[options.length - 1].delta);
    expect(options[options.length - 1].delta).toBeGreaterThan(0);
    for (const o of options) expect(o.delta).toBe(round2(o.cost - swapOptions(current, IDS[10], TODAY)!.currentCost));
  });
});

describe("swapHref: alle onderdelen", () => {
  it("zet r, v, k en p in die volgorde en codeert speciale tekens", () => {
    expect(swapHref(["a b", "c&d"], "a b", 3, { kitchen: "tu rks" })).toBe("/demo/wissel?r=a%20b&r=c%26d&v=a%20b&k=tu%20rks&p=3");
  });
});

describe("dieet in wisselen", () => {
  it("zet dieet (en niet de keuken) in de link, exact", () => {
    expect(swapHref(["a", "b"], "a", 2, { diet: "pescotarisch" })).toBe("/demo/wissel?r=a&r=b&v=a&dieet=pescotarisch");
    expect(swapHref(["a", "b"], "a", 3, { kitchen: "turks", diet: "vegetarisch" })).toBe("/demo/wissel?r=a&r=b&v=a&k=turks&p=3&dieet=vegetarisch");
    expect(swapHref(["a", "b"], "a", 2, { diet: "alles" })).not.toContain("dieet");
  });

  it("biedt bij pescotarisch geen vleesrecept aan", async () => {
    const { loadIngredients } = await import("./data");
    const { allowsRecipe } = await import("./diet");
    const ingredients = loadIngredients();
    const ok = recipes.filter((r) => allowsRecipe(r, ingredients, "pescotarisch")).map((r) => r.id);
    const result = swapOptions([ok[0], ok[1]], ok[0], TODAY, 2, "pescotarisch")!;
    expect(result.options.length).toBeGreaterThan(0);
    for (const o of result.options) expect(ok, o.recipeId).toContain(o.recipeId);
    expect(swapOptions([ok[0], ok[1]], ok[0], TODAY, 2)!.options.length).toBeGreaterThan(result.options.length);
  });
});

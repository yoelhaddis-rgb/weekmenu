import { describe, expect, it } from "vitest";
import type { Ingredient, Recipe } from "./algorithm/types";
import { loadRecipes, snapshotInfo } from "./data";
import {
  demoContext,
  exceedsDemoCuisines,
  getDemoMenu,
  parseDemoCount,
  parseDemoCuisines,
  priceAgeDays,
  recipeLines,
  reuseHighlights,
} from "./demo";

const KITCHENS = ["grieks", "mexicaans", "italiaans"];

describe("parseDemoCuisines", () => {
  it("geeft niets terug als er niets is gekozen", () => {
    expect(parseDemoCuisines(undefined, KITCHENS)).toEqual([]);
    expect(parseDemoCuisines("", KITCHENS)).toEqual([]);
  });

  it("neemt een enkele keuken over", () => {
    expect(parseDemoCuisines("mexicaans", KITCHENS)).toEqual(["mexicaans"]);
  });

  it("laat onbekende keukens en dubbelen vallen", () => {
    expect(parseDemoCuisines(["mexicaans", "frans", "mexicaans", "grieks"], KITCHENS)).toEqual(["mexicaans", "grieks"]);
  });

  it("houdt er hoogstens twee over, in de volgorde van de aanvraag", () => {
    expect(parseDemoCuisines(["italiaans", "grieks", "mexicaans"], KITCHENS)).toEqual(["italiaans", "grieks"]);
  });

  it("negeert een verdachte waarde zoals een prototype-naam", () => {
    expect(parseDemoCuisines(["__proto__", "constructor"], KITCHENS)).toEqual([]);
  });
});

describe("parseDemoCount", () => {
  it("gebruikt standaard 3 recepten", () => {
    expect(parseDemoCount(undefined)).toBe(3);
    expect(parseDemoCount("")).toBe(3);
  });

  it("neemt een geldig aantal van 2 tot 6 over", () => {
    expect([2, 3, 4, 5, 6].map((n) => parseDemoCount(String(n)))).toEqual([2, 3, 4, 5, 6]);
  });

  it("valt bij onzin of een aantal buiten het bereik terug op 3", () => {
    for (const bad of ["1", "7", "0", "-2", "2.5", "abc", "4abc", "1e1", "__proto__"]) {
      expect(parseDemoCount(bad), bad).toBe(3);
    }
  });

  it("neemt bij meerdere waarden de eerste", () => {
    expect(parseDemoCount(["5", "2"])).toBe(5);
  });
});

describe("demomenu met een ander aantal recepten", () => {
  it("heeft het gevraagde aantal recepten en geeft de prijs per portie voor 2 personen", () => {
    const menu = getDemoMenu(["mexicaans"], "2026-10-06", 4)!;
    for (const option of menu.options) {
      expect(option.recipeIds).toHaveLength(4);
      expect(option.perPortion).toBeCloseTo(option.cost / 8, 2);
    }
  });

  it("toont de HelloFresh-vergelijking alleen bij 3 recepten, want die prijs geldt voor 3 maaltijden", () => {
    expect(getDemoMenu(["mexicaans"], "2026-10-06", 3)!.options[0].savings).not.toBeNull();
    expect(getDemoMenu(["mexicaans"], "2026-10-06", 4)!.options[0].savings).toBeNull();
    expect(getDemoMenu(["mexicaans"], "2026-10-06", 2)!.options[0].savings).toBeNull();
  });

  it("onthoudt menu's per aantal apart", () => {
    expect(getDemoMenu(["grieks"], "2026-10-06", 3)).not.toBe(getDemoMenu(["grieks"], "2026-10-06", 4));
  });
});

describe("exceedsDemoCuisines", () => {
  it("is onwaar bij hoogstens twee verschillende bekende keukens", () => {
    expect(exceedsDemoCuisines(undefined, KITCHENS)).toBe(false);
    expect(exceedsDemoCuisines(["grieks", "mexicaans"], KITCHENS)).toBe(false);
    expect(exceedsDemoCuisines(["grieks", "grieks"], KITCHENS)).toBe(false);
  });

  it("is waar bij meer dan twee verschillende bekende keukens", () => {
    expect(exceedsDemoCuisines(["grieks", "mexicaans", "italiaans"], KITCHENS)).toBe(true);
  });

  it("telt onbekende keukens niet mee", () => {
    expect(exceedsDemoCuisines(["grieks", "mexicaans", "frans", "__proto__"], KITCHENS)).toBe(false);
  });
});

describe("priceAgeDays", () => {
  it("telt de dagen tussen de prijssnapshot en vandaag", () => {
    expect(priceAgeDays("2026-10-31", "2026-10-05")).toBe(26);
    expect(priceAgeDays("2026-10-05", "2026-10-05")).toBe(0);
  });

  it("wordt niet negatief als de snapshot van de toekomst lijkt", () => {
    expect(priceAgeDays("2026-10-01", "2026-10-05")).toBe(0);
  });
});

describe("demoContext met een andere dag", () => {
  it("houdt de datum voor de vergelijking vast, maar laat bonussen op de gekozen dag meetellen", () => {
    const ctx = demoContext("2026-12-01");
    expect(ctx.today).toBe(snapshotInfo().datum);
    expect(ctx.snapshotDate).toBe(snapshotInfo().datum);
  });
});

describe("demoContext", () => {
  it("rekent met de datum van de prijssnapshot, zodat de demo ook met oudere prijzen werkt", () => {
    const ctx = demoContext();
    expect(ctx.today).toBe(snapshotInfo().datum);
    expect(ctx.snapshotDate).toBe(snapshotInfo().datum);
  });
});

describe("getDemoMenu", () => {
  const recipes = new Map(loadRecipes().map((r) => [r.id, r]));

  it("geeft een beste menu van 3 recepten plus alternatieven, met een AH-link", () => {
    const menu = getDemoMenu([]);

    expect(menu).not.toBeNull();
    expect(menu!.options.length).toBeGreaterThanOrEqual(2);
    for (const option of menu!.options) {
      expect(option.recipeIds).toHaveLength(3);
      expect(option.cost).toBeGreaterThan(0);
      expect(option.url).toMatch(/^https:\/\/www\.ah\.nl\/mijnlijst\/add-multiple\?p=\d+:\d+/);
    }
  });

  it("geeft voor elke keuze die de pagina aanbiedt een menu met besparing", () => {
    const kitchens = [...new Set(loadRecipes().map((r) => r.keuken))].sort();
    const choices = [[], ...kitchens.map((k) => [k]), ...kitchens.flatMap((a, i) => kitchens.slice(i + 1).map((b) => [a, b]))];

    for (const choice of choices) {
      const menu = getDemoMenu(choice);
      expect(menu, choice.join("+") || "vrij").not.toBeNull();
      expect(menu!.options[0].savings?.percentage, choice.join("+") || "vrij").toBeGreaterThan(0);
    }
  }, 60_000);

  it("kiest bij één keuken alleen recepten uit die keuken", () => {
    const menu = getDemoMenu(["mexicaans"])!;
    expect(menu.options.length).toBeGreaterThan(0);
    for (const option of menu.options) {
      for (const id of option.recipeIds) expect(recipes.get(id)?.keuken).toBe("mexicaans");
    }
  });

  it("neemt bij twee keukens beide op in het beste menu", () => {
    const best = getDemoMenu(["grieks", "aziatisch"])!.options[0];
    const kitchens = new Set(best.recipeIds.map((id) => recipes.get(id)?.keuken));
    expect(kitchens).toEqual(new Set(["grieks", "aziatisch"]));
  });

  it("rekent opnieuw op een andere dag, want een bonus kan dan zijn verlopen of begonnen", () => {
    expect(getDemoMenu(["grieks"], "2026-10-06")).not.toBe(getDemoMenu(["grieks"], "2026-10-07"));
  });

  it("onthoudt het resultaat, zodat een bezoeker de server niet steeds laat rekenen", () => {
    expect(getDemoMenu(["grieks", "mexicaans"])).toBe(getDemoMenu(["grieks", "mexicaans"]));
  });

  it("geeft voor dezelfde twee keukens in een andere volgorde hetzelfde menu", () => {
    expect(getDemoMenu(["mexicaans", "grieks"])).toBe(getDemoMenu(["grieks", "mexicaans"]));
  });

  it("gaat uit van een lege voorraad: de demo kent de klant niet", () => {
    const best = getDemoMenu([])!.options[0];
    expect(best.review).toEqual([]);
    expect(best.selfArranged).toEqual([]);
  });
});

const ingredients: Record<string, Ingredient> = {
  room: { naam: "Kookroom", type: "bepalend", houdbaarheid: "vers", eenheid: "ml" },
  ui: { naam: "Ui", type: "staple", houdbaarheid: "koelkast", eenheid: "stuk" },
  knoflook: { naam: "Knoflook", type: "staple", houdbaarheid: "droog", eenheid: "teen" },
  bonen: { naam: "Kidneybonen (blik)", type: "staple", houdbaarheid: "droog", eenheid: "blik" },
  rijst: { naam: "Rijst", type: "staple", houdbaarheid: "droog", eenheid: "g" },
  oregano: { naam: "Oregano (gedroogd)", type: "staple", houdbaarheid: "droog", eenheid: "g" },
  mais: { naam: "Mais (blik)", type: "staple", houdbaarheid: "droog", eenheid: "blik" },
};
const recipe = (id: string, lines: [string, number][]): Recipe => ({
  id,
  naam: id.toUpperCase(),
  keuken: "test",
  vegetarisch: true,
  ingredienten: lines.map(([lineId, hoeveelheid]) => ({ id: lineId, hoeveelheid })),
});

describe("recipeLines", () => {
  it("schrijft hoeveelheid, eenheid en naam op", () => {
    const r = recipe("a", [["rijst", 250], ["knoflook", 2], ["bonen", 1], ["ui", 2], ["room", 150]]);
    expect(recipeLines(r, ingredients)).toEqual([
      "250 g rijst",
      "2 teen knoflook",
      "1 blik kidneybonen",
      "2 ui",
      "150 ml kookroom",
    ]);
  });

  it("laat een eenheid die al tussen haakjes in de naam staat niet dubbel zien en schrijft kleine letters", () => {
    expect(recipeLines(recipe("a", [["bonen", 1]]), ingredients)).toEqual(["1 blik kidneybonen"]);
  });

  it("houdt een andere toelichting tussen haakjes wel", () => {
    expect(recipeLines(recipe("a", [["oregano", 2]]), ingredients)).toEqual(["2 g oregano (gedroogd)"]);
  });

  it("schrijft een halve hoeveelheid met een komma", () => {
    expect(recipeLines(recipe("a", [["mais", 0.5]]), ingredients)).toEqual(["0,5 blik mais"]);
  });

  it("valt terug op de id als een ingrediënt onbekend is", () => {
    expect(recipeLines(recipe("a", [["mysterie", 3]]), ingredients)).toEqual(["3 mysterie"]);
  });
});

describe("reuseHighlights", () => {
  const recipes = [
    recipe("a", [["room", 100], ["ui", 1], ["rijst", 200]]),
    recipe("b", [["room", 150], ["knoflook", 2]]),
    recipe("c", [["ui", 1], ["rijst", 200]]),
  ];
  const shoppingList = [
    { ingredientId: "room", productId: "1", name: "AH Kookroom 250 ml", count: 1, unitPrice: 1.5, lineCost: 1.5 },
    { ingredientId: "ui", productId: "2", name: "AH Gele uien (3 stuks)", count: 1, unitPrice: 0.9, lineCost: 0.9 },
    { ingredientId: "rijst", productId: "3", name: "AH Basmatirijst 400 g", count: 1, unitPrice: 1.4, lineCost: 1.4 },
    { ingredientId: "knoflook", productId: "4", name: "AH Knoflook", count: 1, unitPrice: 0.8, lineCost: 0.8 },
  ];

  it("noemt ingrediënten die in meer dan één recept zitten, met de verpakking die daarvoor is gekocht", () => {
    const result = reuseHighlights(["a", "b", "c"], shoppingList, recipes, ingredients);

    expect(result.map((h) => h.ingredientId).sort()).toEqual(["rijst", "room", "ui"]);
    const room = result.find((h) => h.ingredientId === "room")!;
    expect(room).toMatchObject({ naam: "kookroom", recipes: 2, packs: 1, product: "AH Kookroom 250 ml" });
  });

  it("noemt ingrediënten uit één recept niet", () => {
    const result = reuseHighlights(["a", "b", "c"], shoppingList, recipes, ingredients);
    expect(result.some((h) => h.ingredientId === "knoflook")).toBe(false);
  });

  it("telt alleen de recepten van dit menu", () => {
    const result = reuseHighlights(["a", "b"], shoppingList, recipes, ingredients);
    expect(result.map((h) => h.ingredientId)).toEqual(["room"]);
  });

  it("noemt geen ingrediënt waarvoor elk recept een eigen verpakking koopt", () => {
    const own = shoppingList.map((l) => (l.ingredientId === "room" ? { ...l, count: 2 } : l));
    const result = reuseHighlights(["a", "b"], own, recipes, ingredients);
    expect(result.some((h) => h.ingredientId === "room")).toBe(false);
  });

  it("slaat ingrediënten over die niet gekocht worden", () => {
    const result = reuseHighlights(["a", "b", "c"], shoppingList.filter((l) => l.ingredientId !== "room"), recipes, ingredients);
    expect(result.some((h) => h.ingredientId === "room")).toBe(false);
  });

  it("noemt alle gekochte producten van het ingrediënt", () => {
    const withD = [...recipes, recipe("d", [["ui", 1]])];
    const two = [...shoppingList, { ...shoppingList[1], productId: "9", name: "AH Rode uien", count: 1 }];
    const ui = reuseHighlights(["a", "c", "d"], two, withD, ingredients).find((h) => h.ingredientId === "ui")!;
    expect(ui.product).toBe("AH Gele uien (3 stuks) + AH Rode uien");
  });

  it("telt verpakkingen van verschillende producten voor hetzelfde ingrediënt bij elkaar op", () => {
    const withD = [...recipes, recipe("d", [["ui", 1]])];
    const two = [...shoppingList, { ...shoppingList[1], productId: "9", name: "AH Rode uien", count: 1 }];
    const ui = reuseHighlights(["a", "c", "d"], two, withD, ingredients).find((h) => h.ingredientId === "ui")!;
    expect(ui).toMatchObject({ recipes: 3, packs: 2 });
  });
});

describe("aantal personen in de demo", () => {
  it("schaalt de recepten in de demo-context en onthoudt het aantal personen", () => {
    const base = demoContext("2026-10-06");
    const four = demoContext("2026-10-06", 4);
    expect(base.persons).toBe(2);
    expect(four.persons).toBe(4);
    const [a, b] = [base.recipes[0].ingredienten[0].hoeveelheid, four.recipes[0].ingredienten[0].hoeveelheid];
    expect(b).toBe(a * 2);
  });

  it("houdt de menu's per aantal personen uit elkaar", () => {
    const two = getDemoMenu(["mexicaans"], "2026-10-06", 3, 2)!;
    const four = getDemoMenu(["mexicaans"], "2026-10-06", 3, 4)!;
    expect(four).not.toBe(two);
    expect(four.options[0].cost).toBeGreaterThan(two.options[0].cost);
    expect(getDemoMenu(["mexicaans"], "2026-10-06", 3, 4)).toBe(four);
  });
});

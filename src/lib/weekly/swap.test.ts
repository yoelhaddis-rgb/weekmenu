import { beforeEach, describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import { MemoryStore } from "../store/memory";
import { chooseOption, confirmMenu, createCustomer, generateMenuFor, setNotInStock, type ServiceContext } from "./service";
import { recomputeOption } from "./menu";
import { getSwapSuggestions, swapRecipe } from "./swap";
import type { Customer } from "./types";

const TODAY = "2026-10-09";
const ing = (naam: string, over: Partial<Ingredient> = {}): Ingredient => ({
  naam,
  type: "staple",
  houdbaarheid: "droog",
  eenheid: "g",
  ...over,
});
const rec = (id: string, lines: [string, number][]): Recipe => ({
  id,
  naam: id,
  keuken: "a",
  vegetarisch: true,
  ingredienten: lines.map(([lineId, hoeveelheid]) => ({ id: lineId, hoeveelheid })),
});

const catalog: Catalog = {
  ingredients: {
    rijst: ing("Rijst"),
    olie: ing("Olie"),
    spinazie: ing("Spinazie", { type: "bepalend", houdbaarheid: "vers" }),
    zeldzaam: ing("Zeldzaam", { type: "bepalend" }),
  },
  products: {
    rijst: [{ id: "101", name: "Rijst 400 g", size: 400, price: 1.0 }],
    olie: [{ id: "102", name: "Olie 250 ml", size: 250, price: 2.0 }],
    spinazie: [{ id: "103", name: "Spinazie 200 g", size: 200, price: 1.5 }],
    zeldzaam: [{ id: "104", name: "Zeldzaam", size: 100, price: 9, available: false }],
  },
};
const recipes: Recipe[] = [
  rec("a1", [["rijst", 200], ["olie", 20]]),
  rec("a2", [["rijst", 200], ["olie", 20]]),
  rec("a3", [["rijst", 200], ["olie", 20]]),
  rec("a4", [["rijst", 200], ["olie", 20]]),
  rec("s1", [["rijst", 100], ["spinazie", 100]]),
  rec("z1", [["rijst", 100], ["zeldzaam", 10]]),
];
const ctx: ServiceContext = {
  recipes,
  catalog,
  reference: { prijsPerPortie: 7.58, datum: "2026-09-29", bron: "test", portiesPerBox: 6 },
  today: TODAY,
  snapshotDate: "2026-10-08",
};

let store: MemoryStore;
let customer: Customer;
beforeEach(async () => {
  store = new MemoryStore();
  customer = await createCustomer(store, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
});

async function generate() {
  const result = await generateMenuFor(store, customer.id, ctx);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

describe("getSwapSuggestions", () => {
  it("noemt alle recepten die nog niet in het menu zitten, met de meerprijs, goedkoopste eerst", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;

    const result = await getSwapSuggestions(store, token, replace, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.currentCost).toBe(menu.options[0].cost);
    const ids = result.suggestions.map((s) => s.recipeId);
    for (const inMenu of menu.options[0].recipeIds) expect(ids).not.toContain(inMenu);
    expect(ids).toContain("s1");
    expect(ids).not.toContain("z1"); // geen leverbaar product: valt af
    const extra = result.suggestions.map((s) => s.extraCost);
    expect(extra).toEqual([...extra].sort((a, b) => a - b));
  });

  it("laat zien dat een recept met een vers ingrediënt verspilling geeft, en een recept met alleen houdbare niet", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;

    const result = await getSwapSuggestions(store, token, replace, ctx);

    if (!result.ok) throw new Error(result.reason);
    const spinach = result.suggestions.find((s) => s.recipeId === "s1")!;
    expect(spinach.wasteValue).toBeGreaterThan(0);
    const plain = result.suggestions.find((s) => s.recipeId.startsWith("a"));
    if (plain) expect(plain.wasteValue).toBe(0);
  });

  it("telt alleen de extra verspilling ten opzichte van het huidige menu", async () => {
    const { token, menu } = await generate();
    const [first, second] = menu.options[0].recipeIds;
    // Met spinazie in het menu is er al 0,75 aan verse producten over; een houdbaar recept erbij voegt daar niets aan toe.
    const swapped = await swapRecipe(store, token, { replaceId: first, withId: "s1" }, ctx);
    if (!swapped.ok) throw new Error(swapped.reason);
    expect(swapped.menu.options[0].basket.verseWasteValue).toBe(0.75);

    const result = await getSwapSuggestions(store, token, second, ctx);

    if (!result.ok) throw new Error(result.reason);
    const plain = result.suggestions.find((x) => x.recipeId.startsWith("a"))!;
    expect(plain.wasteValue).toBe(0);
  });

  it("geeft precies de meerprijs die de wissel daarna ook echt oplevert", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;
    const before = await getSwapSuggestions(store, token, replace, ctx);
    if (!before.ok) throw new Error(before.reason);
    const spinach = before.suggestions.find((s) => s.recipeId === "s1")!;

    const swapped = await swapRecipe(store, token, { replaceId: replace, withId: "s1" }, ctx);

    if (!swapped.ok) throw new Error(swapped.reason);
    expect(swapped.menu.options[0].cost).toBe(spinach.cost);
    expect(Math.round((spinach.cost - menu.options[0].cost) * 100) / 100).toBe(spinach.extraCost);
  });

  it("weigert een recept dat niet in het gekozen menu zit en een slecht token", async () => {
    const { token } = await generate();

    expect(await getSwapSuggestions(store, token, "s1", ctx)).toEqual({ ok: false, reason: "recept zit niet in het menu" });
    expect(await getSwapSuggestions(store, "nonsens", "a1", ctx)).toEqual({ ok: false, reason: "ongeldig" });
  });

  it("kijkt naar het gekozen menu, niet naar het eerste", async () => {
    const { token, menu } = await generate();
    expect(menu.options.length).toBeGreaterThan(1);
    await chooseOption(store, token, 1, TODAY);
    const [replace] = menu.options[1].recipeIds;

    const result = await getSwapSuggestions(store, token, replace, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.currentCost).toBe(menu.options[1].cost);
  });
});

describe("getSwapSuggestions: prijsmoment", () => {
  const later: ServiceContext = {
    ...ctx,
    today: "2026-10-13",
    snapshotDate: "2026-10-12",
    catalog: { ...catalog, products: { ...catalog.products, rijst: [{ id: "101", name: "Rijst 400 g", size: 400, price: 1.5 }] } },
  };

  it("vergelijkt met het huidige menu tegen dezelfde (nieuwe) prijzen, niet tegen de opgeslagen oude prijs", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;
    const sameIngredients = ["a1", "a2", "a3", "a4"].find((id) => !menu.options[0].recipeIds.includes(id))!;

    const result = await getSwapSuggestions(store, token, replace, later);

    if (!result.ok) throw new Error(result.reason);
    const swap = result.suggestions.find((s) => s.recipeId === sameIngredients)!;
    expect(swap.extraCost).toBe(0);
    expect(result.currentCost).not.toBe(menu.options[0].cost);
  });

  it("meldt dat de prijzen verouderd zijn in plaats van voorstellen te tonen die bij het kiezen falen", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;

    expect(await getSwapSuggestions(store, token, replace, { ...ctx, today: "2026-10-13", snapshotDate: "2026-10-01" })).toEqual({
      ok: false,
      reason: "prijzen verouderd",
    });
  });
});

describe("swapRecipe", () => {
  it("laat geen twee identieke opties achter als de wissel een andere optie evenaart", async () => {
    const { token, menu } = await generate();
    const stored = (await store.getMenu(menu.id))!;
    const [r1, r2, r3] = stored.options[0].recipeIds;
    const spare = ["a1", "a2", "a3", "a4"].find((id) => !stored.options[0].recipeIds.includes(id))!;
    // optie 1 wordt {r1, r2, spare}; wisselt de klant r3 voor spare, dan is optie 0 gelijk aan optie 1.
    stored.options[1] = recomputeOption(ctx, [], [r1, r2, spare], [], []);
    await store.saveMenu(stored);

    const result = await swapRecipe(store, token, { replaceId: r3, withId: spare }, ctx);

    if (!result.ok) throw new Error(result.reason);
    const keys = result.menu.options.map((o) => [...o.recipeIds].sort().join(","));
    expect(new Set(keys).size).toBe(keys.length);
    expect(result.menu.options[result.menu.chosen].recipeIds.sort()).toEqual([r1, r2, spare].sort());
  });


  it("vervangt het recept in het gekozen menu en laat de andere opties ongemoeid", async () => {
    const { token, menu } = await generate();
    const [replace, ...rest] = menu.options[0].recipeIds;

    const result = await swapRecipe(store, token, { replaceId: replace, withId: "s1" }, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options[0].recipeIds.sort()).toEqual([...rest, "s1"].sort());
    expect(result.menu.options[1]).toEqual(menu.options[1]);
    expect(result.menu.options[0].items.some((i) => i.productId === "103")).toBe(true);
    expect((await store.getMenu(menu.id))!.options[0].recipeIds).toContain("s1");
    const history = (await store.getCustomer(customer.id))!.history;
    expect(history.find((h) => h.weekOf === menu.weekOf)!.recipeIds).toContain("s1");
  });

  it("onthoudt de voorraadcorrecties van de klant", async () => {
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: "2026-08-20" }],
    });
    const { token, menu } = await generate();
    await setNotInStock(store, token, ["olie"], ctx);
    const [replace] = menu.options[0].recipeIds;

    const result = await swapRecipe(store, token, { replaceId: replace, withId: "s1" }, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.notInStock).toEqual(["olie"]);
    expect(result.menu.options[0].items).toContainEqual({ productId: "102", count: 1 });
  });

  it("weigert zonder iets te bewaren: onbekend of al aanwezig recept, recept zonder leverbaar product, recept dat niet in het menu zit", async () => {
    const { token, menu } = await generate();
    const [replace, other] = menu.options[0].recipeIds;

    expect(await swapRecipe(store, token, { replaceId: replace, withId: "bestaat-niet" }, ctx)).toEqual({
      ok: false,
      reason: "recept niet meer beschikbaar",
    });
    expect(await swapRecipe(store, token, { replaceId: replace, withId: other }, ctx)).toEqual({
      ok: false,
      reason: "recept zit al in het menu",
    });
    expect(await swapRecipe(store, token, { replaceId: replace, withId: "z1" }, ctx)).toEqual({
      ok: false,
      reason: "producten niet meer beschikbaar",
    });
    expect(await swapRecipe(store, token, { replaceId: "s1", withId: "a4" }, ctx)).toEqual({
      ok: false,
      reason: "recept zit niet in het menu",
    });
    expect(await store.getMenu(menu.id)).toEqual(menu);
  });

  it("weigert na bevestiging, en bij een slecht of verlopen token", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;

    expect(await swapRecipe(store, "nonsens", { replaceId: replace, withId: "s1" }, ctx)).toEqual({ ok: false, reason: "ongeldig" });
    expect(await swapRecipe(store, token, { replaceId: replace, withId: "s1" }, { ...ctx, today: "2026-10-20" })).toEqual({
      ok: false,
      reason: "verlopen",
    });
    await confirmMenu(store, token, ctx);
    expect(await swapRecipe(store, token, { replaceId: replace, withId: "s1" }, ctx)).toEqual({
      ok: false,
      reason: "al bevestigd",
    });
  });

  it("legt de wissel vast als gebeurtenis", async () => {
    const { token, menu } = await generate();
    const [replace] = menu.options[0].recipeIds;

    await swapRecipe(store, token, { replaceId: replace, withId: "s1" }, ctx);

    expect((await store.listEvents()).map((e) => e.type)).toContain("recept_gewisseld");
  });
});

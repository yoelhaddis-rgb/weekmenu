import { beforeEach, describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import { MemoryStore } from "../store/memory";
import { setCuisinePreference } from "./cuisines";
import {
  chooseOption,
  confirmMenu,
  createCustomer,
  generateMenuFor,
  getMenuView,
  setNotInStock,
  type ServiceContext,
} from "./service";
import type { Customer } from "./types";

const TODAY = "2026-10-09";
const ing = (naam: string): Ingredient => ({ naam, type: "staple", houdbaarheid: "droog", eenheid: "g" });
const rec = (id: string, keuken: string): Recipe => ({
  id,
  naam: id,
  keuken,
  vegetarisch: true,
  ingredienten: [{ id: "rijst", hoeveelheid: 200 }, { id: "olie", hoeveelheid: 20 }],
});
const catalog: Catalog = {
  ingredients: { rijst: ing("Rijst"), olie: ing("Olie") },
  products: {
    rijst: [{ id: "101", name: "Rijst", size: 400, price: 1.0 }],
    olie: [{ id: "102", name: "Olie", size: 250, price: 2.0 }],
  },
};
const recipes: Recipe[] = [
  ...[1, 2, 3, 4].map((n) => rec(`a${n}`, "a")),
  ...[1, 2, 3, 4].map((n) => rec(`b${n}`, "b")),
  ...[1, 2, 3, 4].map((n) => rec(`c${n}`, "c")),
  rec("d1", "d"),
];
const kitchens = new Map(recipes.map((r) => [r.id, r.keuken]));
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
async function generate(c: ServiceContext = ctx) {
  const result = await generateMenuFor(store, customer.id, c);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const kitchensIn = (ids: string[]) => new Set(ids.map((id) => kitchens.get(id)));

describe("generateMenuFor met een opgeslagen voorkeur", () => {
  it("valt terug op een menu zonder voorkeur, met een waarschuwing, als de voorkeur geen menu oplevert", async () => {
    await store.saveCustomer({ ...customer, cuisinePreference: { cuisines: ["d"] } });

    const result = await generateMenuFor(store, customer.id, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options[0].recipeIds).toHaveLength(3);
    expect(result.problems.some((p) => p.severity === "waarschuwing" && p.bericht.includes("keuze"))).toBe(true);
  });

  it("past een opgeslagen voorkeur toe en geeft dan geen waarschuwing", async () => {
    await store.saveCustomer({ ...customer, cuisinePreference: { cuisines: ["b"] } });

    const result = await generateMenuFor(store, customer.id, ctx);

    if (!result.ok) throw new Error(result.reason);
    for (const option of result.menu.options) expect(kitchensIn(option.recipeIds)).toEqual(new Set(["b"]));
    expect(result.problems.some((p) => p.bericht.includes("keuze"))).toBe(false);
  });
});

describe("setCuisinePreference: details", () => {
  it("meet de geschiedenis vanaf de datum van het menu, ook als de klant later in de week opnieuw samenstelt", async () => {
    const many: ServiceContext = { ...ctx, recipes: [1, 2, 3, 4, 5, 6].map((n) => rec(`a${n}`, "a")) };
    await store.saveCustomer({
      ...customer,
      history: [{ weekOf: "2026-09-11", keuken: "a", recipeIds: ["a1", "a2", "a3"] }], // 28 dagen vóór het menu
    });
    const { token } = await generate(many);

    const later: ServiceContext = { ...many, today: "2026-10-12" }; // 31 dagen na die geschiedenis
    const result = await setCuisinePreference(store, token, { cuisines: ["a"] }, later);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options[0].recipeIds).toEqual(["a4", "a5", "a6"]);
  });

  it("kiest rekening houdend met voorraad die de klant niet in huis heeft", async () => {
    const olie: Catalog = {
      ingredients: { rijst: ing("Rijst"), olie: ing("Olie") },
      products: {
        rijst: [{ id: "101", name: "Rijst", size: 400, price: 2 }],
        olie: [{ id: "102", name: "Olie", size: 100, price: 3 }],
      },
    };
    const lines = (id: string, keuken: string, ingredient: string, amount: number): Recipe => ({
      id,
      naam: id,
      keuken,
      vegetarisch: true,
      ingredienten: [{ id: ingredient, hoeveelheid: amount }],
    });
    const custom: ServiceContext = {
      ...ctx,
      catalog: olie,
      recipes: [
        ...[1, 2, 3].map((n) => lines(`a${n}`, "a", "olie", 100)),
        ...[1, 2, 3].map((n) => lines(`b${n}`, "b", "rijst", 200)),
      ],
    };
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: "2026-09-20" }],
    });
    const { token } = await generate(custom);
    await setNotInStock(store, token, ["olie"], custom);
    await setCuisinePreference(store, token, { cuisines: ["a", "b"] }, custom);

    const result = await setCuisinePreference(store, token, { cuisines: [] }, custom);

    if (!result.ok) throw new Error(result.reason);
    // Zonder die olie kost de a-week 3 x 3 = 9 en de b-week 2 x 2 = 4.
    expect(result.menu.options[0].recipeIds).toEqual(["b1", "b2", "b3"]);
  });

  it("zet de keuze terug op de beste optie, maar doet niets als de voorkeur niet verandert", async () => {
    const { token } = await generate();
    await setCuisinePreference(store, token, { cuisines: ["a", "b"] }, ctx);
    await chooseOption(store, token, 1, TODAY);

    const same = await setCuisinePreference(store, token, { cuisines: ["a", "b"] }, ctx);
    if (!same.ok) throw new Error(same.reason);
    expect(same.menu.chosen).toBe(1);

    const other = await setCuisinePreference(store, token, { cuisines: ["a", "c"] }, ctx);
    if (!other.ok) throw new Error(other.reason);
    expect(other.menu.chosen).toBe(0);
  });
});

describe("aantal recepten bij een keukenkeuze", () => {
  const many: ServiceContext = {
    ...ctx,
    recipes: [
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => rec(`a${n}`, "a")),
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => rec(`b${n}`, "b")),
      rec("d1", "d"),
    ],
  };

  it("houdt het gekozen aantal van de klant aan na het kiezen van een keuken", async () => {
    await store.saveCustomer({ ...customer, aantalRecepten: 6 });
    const generated = await generateMenuFor(store, customer.id, many);
    if (!generated.ok) throw new Error(generated.reason);

    const result = await setCuisinePreference(store, generated.token, { cuisines: ["b"] }, many);

    if (!result.ok) throw new Error(result.reason);
    for (const option of result.menu.options) expect(option.recipeIds).toHaveLength(6);
    expect((await store.getCustomer(customer.id))!.history.at(-1)!.recipeIds).toHaveLength(6);
  });

  it("houdt 6 recepten aan als de opgeslagen keuken niets oplevert en er teruggevallen wordt", async () => {
    await store.saveCustomer({ ...customer, aantalRecepten: 6, cuisinePreference: { cuisines: ["d"] } });

    const result = await generateMenuFor(store, customer.id, many);

    if (!result.ok) throw new Error(result.reason);
    expect(result.problems.some((p) => p.bericht.includes("keuze"))).toBe(true);
    for (const option of result.menu.options) expect(option.recipeIds).toHaveLength(6);
  });
});

describe("setCuisinePreference", () => {
  it("maakt met één gekozen keuken alle opties van die keuken, met hetzelfde token en menu", async () => {
    const { token, menu } = await generate();

    const result = await setCuisinePreference(store, token, { cuisines: ["b"] }, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.id).toBe(menu.id);
    expect(result.menu.chosen).toBe(0);
    for (const option of result.menu.options) expect(kitchensIn(option.recipeIds)).toEqual(new Set(["b"]));
    expect((await getMenuView(store, token, TODAY)).status).toBe("ok");
    expect((await store.getMenu(menu.id))!.options[0].recipeIds).toEqual(result.menu.options[0].recipeIds);
  });

  it("laat met twee gekozen keukens in elke optie beide keukens voorkomen", async () => {
    const { token } = await generate();

    const result = await setCuisinePreference(store, token, { cuisines: ["a", "c"] }, ctx);

    if (!result.ok) throw new Error(result.reason);
    for (const option of result.menu.options) expect(kitchensIn(option.recipeIds)).toEqual(new Set(["a", "c"]));
  });

  it("kiest met 'één keuken' zonder naam een menu met precies één keuken", async () => {
    const { token } = await generate();

    const result = await setCuisinePreference(store, token, { cuisines: [], single: true }, ctx);

    if (!result.ok) throw new Error(result.reason);
    for (const option of result.menu.options) expect(kitchensIn(option.recipeIds).size).toBe(1);
  });

  it("onthoudt de keuze voor de volgende weken en past die toe bij het volgende menu", async () => {
    const { token } = await generate();
    await setCuisinePreference(store, token, { cuisines: ["c"] }, ctx);

    expect((await store.getCustomer(customer.id))!.cuisinePreference).toEqual({ cuisines: ["c"] });
    const next: ServiceContext = { ...ctx, today: "2026-10-16", snapshotDate: "2026-10-15" };
    const second = await generateMenuFor(store, customer.id, next);
    if (!second.ok) throw new Error(second.reason);

    for (const option of second.menu.options) expect(kitchensIn(option.recipeIds)).toEqual(new Set(["c"]));
  });

  it("wist de voorkeur bij 'verras me' (lege keuze)", async () => {
    const { token } = await generate();
    await setCuisinePreference(store, token, { cuisines: ["b"] }, ctx);

    const result = await setCuisinePreference(store, token, { cuisines: [] }, ctx);

    expect(result.ok).toBe(true);
    expect((await store.getCustomer(customer.id))!.cuisinePreference).toBeUndefined();
  });

  it("onthoudt voorraadcorrecties en vervangt de geschiedenis van deze week in plaats van er een bij te zetten", async () => {
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: "2026-08-20" }],
    });
    const { token } = await generate();
    await setNotInStock(store, token, ["olie"], ctx);

    const result = await setCuisinePreference(store, token, { cuisines: ["b"] }, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.notInStock).toEqual(["olie"]);
    const history = (await store.getCustomer(customer.id))!.history;
    expect(history.filter((h) => h.weekOf === TODAY)).toHaveLength(1);
    expect(kitchensIn(history.find((h) => h.weekOf === TODAY)!.recipeIds)).toEqual(new Set(["b"]));
  });

  it("weigert zonder iets te bewaren: onbekende keuken, te veel of dubbele keukens, en een keuken met te weinig recepten", async () => {
    const { token, menu } = await generate();

    expect(await setCuisinePreference(store, token, { cuisines: ["bestaat-niet"] }, ctx)).toEqual({
      ok: false,
      reason: "onbekende keuken",
    });
    expect(await setCuisinePreference(store, token, { cuisines: ["a", "b", "c"] }, ctx)).toEqual({
      ok: false,
      reason: "kies hoogstens 2 keukens",
    });
    expect(await setCuisinePreference(store, token, { cuisines: ["a", "a"] }, ctx)).toEqual({
      ok: false,
      reason: "kies twee verschillende keukens",
    });
    expect(await setCuisinePreference(store, token, { cuisines: ["d"] }, ctx)).toEqual({
      ok: false,
      reason: "geen menu mogelijk met die keuze",
    });
    expect(await store.getMenu(menu.id)).toEqual(menu);
    expect((await store.getCustomer(customer.id))!.cuisinePreference).toBeUndefined();
  });

  it("weigert na bevestiging, bij een slecht of verlopen token en bij verouderde prijzen", async () => {
    const { token } = await generate();

    expect(await setCuisinePreference(store, "nonsens", { cuisines: ["b"] }, ctx)).toEqual({ ok: false, reason: "ongeldig" });
    expect(await setCuisinePreference(store, token, { cuisines: ["b"] }, { ...ctx, today: "2026-10-20" })).toEqual({
      ok: false,
      reason: "verlopen",
    });
    expect(await setCuisinePreference(store, token, { cuisines: ["b"] }, { ...ctx, snapshotDate: "2026-09-01" })).toEqual({
      ok: false,
      reason: "prijzen verouderd",
    });
    await confirmMenu(store, token, ctx);
    expect(await setCuisinePreference(store, token, { cuisines: ["b"] }, ctx)).toEqual({ ok: false, reason: "al bevestigd" });
  });

  it("legt de keuze vast als gebeurtenis en toont de voorkeur in de weergave", async () => {
    const { token } = await generate();
    await chooseOption(store, token, 0, TODAY);

    await setCuisinePreference(store, token, { cuisines: ["a", "b"] }, ctx);

    expect((await store.listEvents()).map((e) => e.type)).toContain("keuken_gekozen");
    const view = await getMenuView(store, token, TODAY);
    if (view.status !== "ok") throw new Error(view.status);
    expect(view.view.cuisinePreference).toEqual({ cuisines: ["a", "b"] });
  });

  it("geeft zonder keuze een lege voorkeur in de weergave", async () => {
    const { token } = await generate();

    const view = await getMenuView(store, token, TODAY);

    if (view.status !== "ok") throw new Error(view.status);
    expect(view.view.cuisinePreference).toEqual({ cuisines: [] });
  });
});

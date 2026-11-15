import { beforeEach, describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import { buildWeeklyMenu } from "./menu";
import { MemoryStore } from "../store/memory";
import type { Customer as StoredCustomer, WeeklyMenu as StoredMenu } from "./types";
import {
  canSendWhatsApp,
  chooseOption,
  completeOnboarding,
  confirmMenu,
  createCustomer,
  generateMenuFor,
  getMenuView,
  optOut,
  rejectSubstitutions,
  resolveMenu,
  saveReview,
  setNotInStock,
  type ServiceContext,
} from "./service";
import { hashToken, isValidTokenFormat } from "./tokens";
import type { Customer, Reference, WeeklyMenu } from "./types";

const TODAY = "2026-10-09";
const daysAgo = (days: number) => {
  const d = new Date(`${TODAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

const ing = (naam: string, over: Partial<Ingredient> = {}): Ingredient => ({
  naam,
  type: "staple",
  houdbaarheid: "droog",
  eenheid: "g",
  ...over,
});
const rec = (id: string, lines: [string, number][] = [["rijst", 200], ["olie", 20]]): Recipe => ({
  id,
  naam: id,
  keuken: "a",
  vegetarisch: true,
  ingredienten: lines.map(([lineId, hoeveelheid]) => ({ id: lineId, hoeveelheid })),
});

const catalog: Catalog = {
  ingredients: { rijst: ing("Rijst"), olie: ing("Olie") },
  products: {
    rijst: [{ id: "101", name: "AH Rijst 400 g", size: 400, price: 1.0 }],
    olie: [{ id: "102", name: "AH Olie 250 ml", size: 250, price: 2.0 }],
  },
};
const reference: Reference = { prijsPerPortie: 7.58, datum: "2026-09-29", bron: "test", portiesPerBox: 6 };
const ctx: ServiceContext = {
  recipes: [1, 2, 3, 4].map((n) => rec(`a${n}`)),
  catalog,
  reference,
  today: TODAY,
  snapshotDate: "2026-10-08",
};

let store: MemoryStore;
let customer: Customer;

beforeEach(async () => {
  store = new MemoryStore();
  customer = await createCustomer(store, { naam: "Test Klant", telefoon: "+31612345678", whatsappOptIn: true });
});

async function generate(c: ServiceContext = ctx, id: string = customer.id) {
  const result = await generateMenuFor(store, id, c);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

describe("createCustomer", () => {
  it("maakt een klant met een uniek id, een tijdstip van toestemming en zonder voorraad of geschiedenis", async () => {
    const other = await createCustomer(store, { naam: "Ander", whatsappOptIn: false });

    expect(customer.id).not.toBe(other.id);
    expect(customer).toMatchObject({ onboardingDone: false, stock: [], history: [], naam: "Test Klant" });
    expect(customer.whatsappOptInAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(other.whatsappOptInAt).toBeUndefined();
    expect(await store.getCustomer(customer.id)).toEqual(customer);
  });

  it("mag alleen WhatsApp-berichten ontvangen met toestemming én een telefoonnummer", async () => {
    const other = await createCustomer(store, { naam: "Ander", whatsappOptIn: false });
    const noPhone = await createCustomer(store, { naam: "Zonder", whatsappOptIn: false });

    expect(canSendWhatsApp(customer)).toBe(true);
    expect(canSendWhatsApp(other)).toBe(false);
    expect(canSendWhatsApp({ ...noPhone, whatsappOptInAt: "2026-10-01T00:00:00.000Z" })).toBe(false);
  });

  it("weigert toestemming zonder telefoonnummer, een ongeldig nummer en een lege naam", async () => {
    await expect(createCustomer(store, { naam: "X", whatsappOptIn: true })).rejects.toThrow("telefoon");
    await expect(createCustomer(store, { naam: "X", telefoon: "abc", whatsappOptIn: false })).rejects.toThrow("telefoon");
    await expect(createCustomer(store, { naam: "X", telefoon: "0612345678", whatsappOptIn: false })).rejects.toThrow("telefoon");
    await expect(createCustomer(store, { naam: "   ", whatsappOptIn: false })).rejects.toThrow("naam");
  });
});

describe("verouderde opties", () => {
  const mixedCatalog: Catalog = {
    ingredients: { rijst: ing("Rijst"), olie: ing("Olie"), pasta: ing("Pasta") },
    products: {
      rijst: [{ id: "101", name: "AH Rijst", size: 400, price: 1.0, seen: daysAgo(1) }],
      olie: [{ id: "102", name: "AH Olie", size: 250, price: 2.0, seen: daysAgo(1) }],
      pasta: [{ id: "103", name: "AH Pasta", size: 500, price: 1.0, seen: daysAgo(30) }],
    },
  };
  const mixed: ServiceContext = {
    ...ctx,
    catalog: mixedCatalog,
    recipes: [rec("a1"), rec("a2"), rec("a3"), rec("a4"), rec("s1", [["pasta", 100]]), rec("s2", [["pasta", 100], ["rijst", 50]])],
  };

  it("laat opties met een product ouder dan 7 dagen stil vallen en houdt de verse over", async () => {
    const all = buildWeeklyMenu(mixed, { history: [], stock: [] })!.options;
    expect(all.some((o) => o.priceDate === daysAgo(30))).toBe(true);
    expect(all.some((o) => o.priceDate !== daysAgo(30))).toBe(true);

    const { menu, problems } = await generate(mixed);

    expect(menu.options.length).toBe(all.filter((o) => o.priceDate !== daysAgo(30)).length);
    expect(menu.options.every((o) => o.priceDate !== daysAgo(30))).toBe(true);
    expect(menu.snapshotDate).toBe(daysAgo(1));
    expect(problems.filter((p) => p.severity === "fout")).toEqual([]);
  });

  it("weigert het menu als er geen enkele verse optie overblijft", async () => {
    const old = (date: string): Catalog => ({
      ...catalog,
      products: Object.fromEntries(
        Object.entries(catalog.products).map(([id, list]) => [id, list.map((p) => ({ ...p, seen: date }))]),
      ),
    });
    const result = await generateMenuFor(store, customer.id, { ...ctx, catalog: old(daysAgo(30)) });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("verouderd");
  });
});

describe("aantal recepten", () => {
  const many: ServiceContext = { ...ctx, recipes: [1, 2, 3, 4, 5, 6, 7].map((n) => rec(`a${n}`)) };

  it("bewaart de voorkeur van de klant en kiest dat aantal in het menu", async () => {
    const six = await createCustomer(store, { naam: "Zes", whatsappOptIn: false, aantalRecepten: 6 });
    expect((await store.getCustomer(six.id))!.aantalRecepten).toBe(6);

    const result = await generateMenuFor(store, six.id, many);
    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options[0].recipeIds).toHaveLength(6);
  });

  it("laat het veld weg zonder voorkeur en gedraagt zich dan als 3 (oude klant)", async () => {
    expect((await store.getCustomer(customer.id))!.aantalRecepten).toBeUndefined();

    const result = await generateMenuFor(store, customer.id, many);
    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options[0].recipeIds).toHaveLength(3);
  });

  it("weigert 1 en 7", async () => {
    for (const aantalRecepten of [1, 7]) {
      await expect(createCustomer(store, { naam: "X", whatsappOptIn: false, aantalRecepten })).rejects.toThrow("2 tot 6");
    }
  });
});

describe("generateMenuFor", () => {
  it("bewaart het menu met een hash van het token, een geldigheid van 7 dagen en de geschiedenis van de klant", async () => {
    const result = await generate();

    expect(isValidTokenFormat(result.token)).toBe(true);
    expect(result.menu.tokenHash).toBe(hashToken(result.token));
    expect(JSON.stringify(result.menu)).not.toContain(result.token);
    expect(result.menu).toMatchObject({
      customerId: customer.id,
      weekOf: TODAY,
      validUntil: "2026-10-15",
      keuken: "a",
      snapshotDate: "2026-10-08",
      chosen: 0,
      notInStock: [],
      rejected: [],
    });
    expect(await store.getMenu(result.menu.id)).toEqual(result.menu);
    expect((await store.getCustomer(customer.id))!.history).toEqual([
      { weekOf: TODAY, keuken: "a", recipeIds: result.menu.options[0].recipeIds },
    ]);
  });

  it("weigert te genereren met een verouderde prijssnapshot, voor een onbekende klant en zonder mogelijk menu", async () => {
    expect(await generateMenuFor(store, customer.id, { ...ctx, snapshotDate: "2026-09-01" })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("verouderd"),
    });
    expect(await generateMenuFor(store, "bestaatniet", ctx)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("klant"),
    });
    expect(await generateMenuFor(store, customer.id, { ...ctx, recipes: ctx.recipes.slice(0, 2) })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("geen menu"),
    });
  });

  it("maakt niet stilletjes een tweede menu voor dezelfde week", async () => {
    await generate();

    expect(await generateMenuFor(store, customer.id, ctx)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("al een menu"),
    });
    expect(await store.listMenus(customer.id)).toHaveLength(1);
  });

  it("vervangt bij replace het oude menu: het oude token werkt niet meer en de geschiedenis heeft één regel", async () => {
    const first = await generate();
    const second = await generateMenuFor(store, customer.id, ctx, { replace: true });
    if (!second.ok) throw new Error(second.reason);

    expect(await resolveMenu(store, first.token, TODAY)).toEqual({ status: "vervangen" });
    expect((await resolveMenu(store, second.token, TODAY)).status).toBe("ok");
    expect((await store.getCustomer(customer.id))!.history).toHaveLength(1);
  });
});

describe("resolveMenu", () => {
  it("vindt het menu en de klant bij een geldig token, ook op de laatste geldige dag", async () => {
    const { token, menu } = await generate();

    const resolved = await resolveMenu(store, token, "2026-10-15");

    expect(resolved).toMatchObject({ status: "ok", menu: { id: menu.id } });
    expect(resolved).not.toHaveProperty("customer");
  });

  it("meldt verlopen na de geldigheid en ongeldig voor een onbekend of verkeerd token", async () => {
    const { token } = await generate();

    expect(await resolveMenu(store, token, "2026-10-16")).toEqual({ status: "verlopen" });
    expect(await resolveMenu(store, "abc", TODAY)).toEqual({ status: "ongeldig" });
    expect(await resolveMenu(store, "A".repeat(43), TODAY)).toEqual({ status: "ongeldig" });
  });

  it("opent met het token van de ene klant nooit het menu van een andere klant", async () => {
    const other = await createCustomer(store, { naam: "Ander", whatsappOptIn: false });
    const mine = await generate();
    const theirs = await generate(ctx, other.id);

    const a = await resolveMenu(store, mine.token, TODAY);
    const b = await resolveMenu(store, theirs.token, TODAY);

    expect(a.status === "ok" && a.menu.id).toBe(mine.menu.id);
    expect(b.status === "ok" && b.menu.id).toBe(theirs.menu.id);
    expect(mine.menu.id).not.toBe(theirs.menu.id);
  });
});

describe("getMenuView", () => {
  it("geeft alleen op wat een pagina nodig heeft: geen telefoonnummer, voorraad, geschiedenis, token of interne id's", async () => {
    const { token, menu } = await generate();
    const result = await getMenuView(store, token, TODAY);
    if (result.status !== "ok") throw new Error(result.status);
    const json = JSON.stringify(result.view);

    expect(result.view.voornaam).toBe("Test");
    expect(result.view.options.length).toBeGreaterThanOrEqual(1);
    for (const secret of ["+31612345678", menu.tokenHash, customer.id, menu.id, "tokenHash", "customerId"]) {
      expect(json).not.toContain(secret);
    }
    expect(result.view.options[0]).not.toHaveProperty("basket");
    expect(result.view.options[0]).not.toHaveProperty("coverage");
    expect(result.view).toMatchObject({ confirmed: false, onboardingDone: false, chosen: 0 });
  });

  it("geeft de datum van de prijssnapshot van het menu mee, niet die van de nieuwste snapshot", async () => {
    const { token } = await generate();

    const result = await getMenuView(store, token, TODAY);

    if (result.status !== "ok") throw new Error(result.status);
    expect(result.view.snapshotDate).toBe("2026-10-08");
  });

  it("geeft dezelfde statussen als resolveMenu bij een slecht token", async () => {
    expect(await getMenuView(store, "abc", TODAY)).toEqual({ status: "ongeldig" });
  });
});

describe("chooseOption", () => {
  it("kiest een alternatief en past de geschiedenis aan", async () => {
    const { token, menu } = await generate();
    expect(menu.options.length).toBeGreaterThanOrEqual(2);

    const result = await chooseOption(store, token, 1, TODAY);

    expect(result).toMatchObject({ ok: true, menu: { chosen: 1 } });
    expect((await store.getCustomer(customer.id))!.history[0].recipeIds).toEqual(menu.options[1].recipeIds);
  });

  it("weigert een optie die niet bestaat, een ongeldig token en een verlopen menu", async () => {
    const { token } = await generate();

    expect(await chooseOption(store, token, 9, TODAY)).toEqual({ ok: false, reason: "optie bestaat niet" });
    expect(await chooseOption(store, "abc", 0, TODAY)).toEqual({ ok: false, reason: "ongeldig" });
    expect(await chooseOption(store, token, 0, "2026-10-16")).toEqual({ ok: false, reason: "verlopen" });
  });
});

describe("setNotInStock", () => {
  beforeEach(async () => {
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }],
    });
  });

  it("zet het ingrediënt alsnog in het mandje en haalt de review ervoor weg", async () => {
    const { token, menu } = await generate();
    expect(menu.options[0].review).toHaveLength(1);

    const result = await setNotInStock(store, token, ["olie"], ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.notInStock).toEqual(["olie"]);
    for (const option of result.menu.options) {
      expect(option.items).toContainEqual({ productId: "102", count: 1 });
      expect(option.review).toEqual([]);
    }
  });

  it("vervangt een eerdere keuze, negeert onbekende ingrediënten en begrenst de lijst", async () => {
    const { token } = await generate();
    await setNotInStock(store, token, ["olie"], ctx);

    const reverted = await setNotInStock(store, token, ["bestaatniet", "ook-niet"], ctx);
    if (!reverted.ok) throw new Error(reverted.reason);
    expect(reverted.menu.notInStock).toEqual([]);
    expect(reverted.menu.options[0].items).toEqual([{ productId: "101", count: 2 }]);

    const flood = await setNotInStock(store, token, Array.from({ length: 5000 }, (_, i) => `x${i}`), ctx);
    if (!flood.ok) throw new Error(flood.reason);
    expect(flood.menu.notInStock).toEqual([]);
  });

  it("meldt geen herprijzing zolang de prijssnapshot dezelfde is, ook al verandert het mandje door de correctie", async () => {
    const { token } = await generate();

    const result = await setNotInStock(store, token, ["olie"], ctx);

    expect(result).toMatchObject({ ok: true, repriced: false });
  });

  it("past met het token van de ene klant alleen het menu van die klant aan", async () => {
    const other = await createCustomer(store, { naam: "Ander", whatsappOptIn: false });
    const mine = await generate();
    const theirs = await generate(ctx, other.id);

    await setNotInStock(store, mine.token, ["olie"], ctx);

    expect((await store.getMenu(theirs.menu.id))!.notInStock).toEqual([]);
    expect((await store.getMenu(mine.menu.id))!.notInStock).toEqual(["olie"]);
  });
});

describe("rejectSubstitutions", () => {
  const subCatalog: Catalog = {
    ingredients: { rijst: ing("Rijst"), mozzarella: ing("Mozzarella", { type: "bepalend" }) },
    products: {
      rijst: [{ id: "101", name: "AH Rijst 400 g", size: 400, price: 1.0 }],
      mozzarella: [
        { id: "104", name: "Origineel", size: 200, price: 1.0, primary: true, available: false },
        { id: "103", name: "Alternatief", size: 200, price: 1.5, primary: false },
      ],
    },
  };
  const subCtx: ServiceContext = {
    ...ctx,
    catalog: subCatalog,
    recipes: [1, 2, 3, 4].map((n) => rec(`b${n}`, [["rijst", 100], ["mozzarella", 50]])),
  };

  it("haalt het vervangende product uit het mandje; de klant koopt het zelf", async () => {
    const { token, menu } = await generate(subCtx);
    expect(menu.options[0].review).toEqual([{ type: "substitutie", ingredientId: "mozzarella" }]);

    const result = await rejectSubstitutions(store, token, ["mozzarella"], subCtx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.rejected).toEqual(["mozzarella"]);
    for (const option of result.menu.options) {
      expect(option.selfArranged).toEqual(["mozzarella"]);
      expect(option.items).toEqual([{ productId: "101", count: 1 }]);
      expect(option.review).toEqual([]);
    }
  });

  it("negeert onbekende ingrediënten", async () => {
    const { token } = await generate(subCtx);

    const result = await rejectSubstitutions(store, token, ["bestaatniet"], subCtx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.rejected).toEqual([]);
  });
});

describe("saveReview", () => {
  it("zet voorraadcorrectie en afgewezen vervangers in één keer", async () => {
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }],
    });
    const { token } = await generate();

    const result = await saveReview(store, token, { notInStock: ["olie"], rejected: [] }, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.notInStock).toEqual(["olie"]);
    expect(result.menu.options[0].items).toContainEqual({ productId: "102", count: 1 });
  });

  it("haalt een afgewezen vervanger uit het mandje", async () => {
    const subCtx: ServiceContext = {
      ...ctx,
      catalog: {
        ingredients: { rijst: ing("Rijst"), mozzarella: ing("Mozzarella", { type: "bepalend" }) },
        products: {
          rijst: [{ id: "101", name: "AH Rijst 400 g", size: 400, price: 1.0 }],
          mozzarella: [
            { id: "104", name: "Origineel", size: 200, price: 1.0, primary: true, available: false },
            { id: "103", name: "Alternatief", size: 200, price: 1.5, primary: false },
          ],
        },
      },
      recipes: [1, 2, 3, 4].map((n) => rec(`b${n}`, [["rijst", 100], ["mozzarella", 50]])),
    };
    const { token } = await generate(subCtx);

    const result = await saveReview(store, token, { notInStock: [], rejected: ["mozzarella"] }, subCtx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.rejected).toEqual(["mozzarella"]);
    expect(result.menu.options[0].selfArranged).toEqual(["mozzarella"]);
  });

  it("meldt een herprijzing als de snapshot sinds het genereren is vernieuwd", async () => {
    const { token } = await generate();

    const result = await saveReview(store, token, { notInStock: [], rejected: [] }, { ...ctx, today: "2026-10-13", snapshotDate: "2026-10-12" });

    expect(result).toMatchObject({ ok: true, repriced: true });
  });

  it("past niets aan na bevestiging, en laat bij een fout niets half bewaard achter", async () => {
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }],
    });
    const { token, menu } = await generate();
    await confirmMenu(store, token, ctx);

    expect(await saveReview(store, token, { notInStock: ["olie"], rejected: [] }, ctx)).toEqual({
      ok: false,
      reason: "al bevestigd",
    });
    expect((await store.getMenu(menu.id))!.notInStock).toEqual([]);
  });

  it("slaat bij een mislukte herprijzing niets op", async () => {
    const { token, menu } = await generate();

    const result = await saveReview(store, token, { notInStock: ["olie"], rejected: [] }, { ...ctx, snapshotDate: "2026-09-01" });

    expect(result).toEqual({ ok: false, reason: "prijzen verouderd" });
    expect((await store.getMenu(menu.id))!.notInStock).toEqual([]);
  });
});

describe("completeOnboarding", () => {
  it("zet de aangevinkte staples in de voorraad, rondt de onboarding af en herrekent het menu", async () => {
    const { token, menu } = await generate();
    expect(menu.options[0].items).toContainEqual({ productId: "102", count: 1 });

    const result = await completeOnboarding(store, token, ["olie"], ctx);

    if (!result.ok) throw new Error(result.reason);
    const saved = (await store.getCustomer(customer.id))!;
    expect(saved.onboardingDone).toBe(true);
    expect(saved.stock).toEqual([{ ingredientId: "olie", amountLeft: 250, purchasedOn: TODAY }]);
    expect(result.menu.options[0].items).toEqual([{ productId: "101", count: 2 }]);
  });

  it("haalt een eerder als 'niet in huis' gemarkeerd ingrediënt uit die lijst als de klant het nu wel heeft", async () => {
    const { token } = await generate();
    await setNotInStock(store, token, ["olie"], ctx);

    const result = await completeOnboarding(store, token, ["olie"], ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.notInStock).toEqual([]);
  });

  it("verandert niets bij een tweede keer en negeert onbekende ingrediënten", async () => {
    const { token } = await generate();
    await completeOnboarding(store, token, ["olie", "bestaatniet"], ctx);
    const before = (await store.getCustomer(customer.id))!.stock;

    const again = await completeOnboarding(store, token, ["rijst"], ctx);

    expect(again.ok).toBe(true);
    expect((await store.getCustomer(customer.id))!.stock).toEqual(before);
    expect(before.map((e) => e.ingredientId)).toEqual(["olie"]);
  });
});

describe("confirmMenu", () => {
  it("telt het mandje als aankoop: het restant gaat in de voorraad en het menu is bevestigd", async () => {
    const { token } = await generate();

    const result = await confirmMenu(store, token, ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.confirmedAt).toBeDefined();
    // 3 recepten: 600 g rijst uit 2 x 400 g, 60 ml olie uit 250 ml
    expect((await store.getCustomer(customer.id))!.stock).toEqual(
      expect.arrayContaining([
        { ingredientId: "rijst", amountLeft: 200, purchasedOn: TODAY },
        { ingredientId: "olie", amountLeft: 190, purchasedOn: TODAY },
      ]),
    );
  });

  it("boekt af op het getoonde mandje, ook als de prijzen intussen zijn gewijzigd", async () => {
    const { token } = await generate();
    const changed: ServiceContext = {
      ...ctx,
      snapshotDate: "2026-10-09",
      catalog: { ...catalog, products: { ...catalog.products, rijst: [{ id: "101", size: 1000, price: 3 }] } },
    };

    await confirmMenu(store, token, changed);

    const rijst = (await store.getCustomer(customer.id))!.stock.find((e) => e.ingredientId === "rijst");
    expect(rijst?.amountLeft).toBe(200);
  });

  it("verwerkt dezelfde bevestiging niet twee keer, ook niet bij twee gelijktijdige kliks", async () => {
    const { token } = await generate();

    const [a, b] = await Promise.all([confirmMenu(store, token, ctx), confirmMenu(store, token, ctx)]);

    expect(a.ok && b.ok).toBe(true);
    const stock = (await store.getCustomer(customer.id))!.stock;
    expect(stock.find((e) => e.ingredientId === "rijst")?.amountLeft).toBe(200);
    expect(stock.find((e) => e.ingredientId === "olie")?.amountLeft).toBe(190);
    expect(stock).toHaveLength(2);
  });

  it("gooit voorraad weg die de klant als 'niet in huis' heeft aangegeven", async () => {
    await store.saveCustomer({
      ...customer,
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }],
    });
    const { token } = await generate();
    await setNotInStock(store, token, ["olie"], ctx);

    await confirmMenu(store, token, ctx);

    const olie = (await store.getCustomer(customer.id))!.stock.filter((e) => e.ingredientId === "olie");
    expect(olie).toEqual([{ ingredientId: "olie", amountLeft: 190, purchasedOn: TODAY }]);
  });

  it("herprijst eerst en bevestigt nog niet als de prijzen van het menu verouderd zijn, zodat de klant de nieuwe prijzen ziet", async () => {
    const early: ServiceContext = { ...ctx, today: "2026-10-09", snapshotDate: "2026-10-02" };
    const { token, menu } = await generate(early);
    const later: ServiceContext = { ...ctx, today: "2026-10-14", snapshotDate: "2026-10-13" };

    const result = await confirmMenu(store, token, later);

    if (!result.ok) throw new Error(result.reason);
    expect(result.repriced).toBe(true);
    expect(result.menu.confirmedAt).toBeUndefined();
    expect(result.menu.snapshotDate).toBe("2026-10-13");
    expect((await store.getCustomer(customer.id))!.stock).toEqual([]);
    expect((await store.getMenu(menu.id))!.confirmedAt).toBeUndefined();

    const again = await confirmMenu(store, token, later);
    if (!again.ok) throw new Error(again.reason);
    expect(again.menu.confirmedAt).toBeDefined();
  });

  it("weigert te bevestigen als het menu verouderde prijzen heeft en er geen verse snapshot is", async () => {
    const early: ServiceContext = { ...ctx, today: "2026-10-09", snapshotDate: "2026-10-02" };
    const { token } = await generate(early);

    const result = await confirmMenu(store, token, { ...ctx, today: "2026-10-14", snapshotDate: "2026-10-02" });

    expect(result).toEqual({ ok: false, reason: "prijzen verouderd" });
    expect((await store.getCustomer(customer.id))!.stock).toEqual([]);
  });

  it("weigert een verlopen of onbekend token", async () => {
    const { token } = await generate();

    expect(await confirmMenu(store, token, { ...ctx, today: "2026-10-16" })).toEqual({ ok: false, reason: "verlopen" });
    expect(await confirmMenu(store, "abc", ctx)).toEqual({ ok: false, reason: "ongeldig" });
    expect((await store.getCustomer(customer.id))!.stock).toEqual([]);
  });

  it("staat na de bevestiging geen wijzigingen meer toe", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    expect(await chooseOption(store, token, 1, TODAY)).toEqual({ ok: false, reason: "al bevestigd" });
    expect(await setNotInStock(store, token, ["olie"], ctx)).toEqual({ ok: false, reason: "al bevestigd" });
    expect(await rejectSubstitutions(store, token, [], ctx)).toEqual({ ok: false, reason: "al bevestigd" });
    expect(await completeOnboarding(store, token, ["olie"], ctx)).toEqual({ ok: false, reason: "al bevestigd" });
  });
});

describe("gelijktijdige acties", () => {
  it("verliest geen wijziging als twee acties tegelijk op hetzelfde menu draaien", async () => {
    const { token, menu } = await generate();
    expect(menu.options.length).toBeGreaterThanOrEqual(2);

    await Promise.all([setNotInStock(store, token, ["olie"], ctx), chooseOption(store, token, 1, TODAY)]);

    const saved = (await store.getMenu(menu.id)) as WeeklyMenu;
    expect(saved.notInStock).toEqual(["olie"]);
    expect(saved.chosen).toBe(1);
  });

  it("laat bevestigen en kiezen niet door elkaar lopen: de voorraad en de gekozen optie blijven samen kloppen", async () => {
    const { token, menu } = await generate();

    await Promise.all([chooseOption(store, token, 2, TODAY), confirmMenu(store, token, ctx)]);

    const saved = (await store.getMenu(menu.id))!;
    const stock = (await store.getCustomer(customer.id))!.stock;
    expect(saved.confirmedAt).toBeDefined();
    expect(stock.length).toBeGreaterThan(0);
    const history = (await store.getCustomer(customer.id))!.history;
    expect(history[0].recipeIds).toEqual(saved.options[saved.chosen].recipeIds);
  });
});

/** Een opslag die één keer kan falen, om een crash tussen twee schrijfacties na te bootsen. */
class FlakyStore extends MemoryStore {
  failNext: "saveMenu" | "saveCustomer" | null = null;

  override async saveMenu(menu: StoredMenu): Promise<void> {
    if (this.failNext === "saveMenu") {
      this.failNext = null;
      throw new Error("opslag kapot");
    }
    return super.saveMenu(menu);
  }

  override async saveCustomer(c: StoredCustomer): Promise<void> {
    if (this.failNext === "saveCustomer") {
      this.failNext = null;
      throw new Error("opslag kapot");
    }
    return super.saveCustomer(c);
  }
}

describe("dezelfde week", () => {
  it("weigert een tweede menu op een andere dag van dezelfde week", async () => {
    await generate();

    expect(await generateMenuFor(store, customer.id, { ...ctx, today: "2026-10-10" })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("al een menu"),
    });
  });

  it("staat een nieuw menu toe zodra het vorige is verlopen", async () => {
    await generate();

    const next = await generateMenuFor(store, customer.id, { ...ctx, today: "2026-10-16", snapshotDate: "2026-10-15" });

    expect(next.ok).toBe(true);
  });

  it("verwijdert bij replace op een andere dag de geschiedenisregel van het oude menu", async () => {
    await generate();

    const replaced = await generateMenuFor(store, customer.id, { ...ctx, today: "2026-10-10" }, { replace: true });

    expect(replaced.ok).toBe(true);
    const history = (await store.getCustomer(customer.id))!.history;
    expect(history).toHaveLength(1);
    expect(history[0].weekOf).toBe("2026-10-10");
  });

  it("weigert replace als het bestaande menu al is bevestigd", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    expect(await generateMenuFor(store, customer.id, ctx, { replace: true })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("bevestigd"),
    });
  });

  it("levert bij twee gelijktijdige generaties maar één menu op", async () => {
    const [a, b] = await Promise.all([generateMenuFor(store, customer.id, ctx), generateMenuFor(store, customer.id, ctx)]);

    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await store.listMenus(customer.id)).toHaveLength(1);
  });
});

describe("prijzen wijzigen tijdens de geldigheid van het menu", () => {
  const later: ServiceContext = { ...ctx, today: "2026-10-13", snapshotDate: "2026-10-12" };
  const pricier: Catalog = {
    ...catalog,
    products: { ...catalog.products, rijst: [{ id: "101", name: "AH Rijst 400 g", size: 400, price: 1.5 }] },
  };

  it("herprijst het menu op zijn plaats met behoud van het token en meldt dat", async () => {
    const { token, menu } = await generate();
    expect(menu.options[0].cost).toBe(4);

    const result = await setNotInStock(store, token, [], { ...later, catalog: pricier });

    if (!result.ok) throw new Error(result.reason);
    expect(result.repriced).toBe(true);
    expect(result.menu.snapshotDate).toBe("2026-10-12");
    expect(result.menu.options[0].cost).toBe(5);
    expect((await resolveMenu(store, token, "2026-10-13")).status).toBe("ok");
  });

  it("weigert als de nieuwe prijssnapshot zelf verouderd is", async () => {
    const { token } = await generate();

    expect(await setNotInStock(store, token, [], { ...later, snapshotDate: "2026-10-01" })).toEqual({
      ok: false,
      reason: "prijzen verouderd",
    });
  });

  it("meldt als een product niet meer te leveren is, in plaats van te crashen", async () => {
    const { token } = await generate();
    const gone: Catalog = {
      ...catalog,
      products: { ...catalog.products, rijst: [{ id: "101", size: 400, price: 1, available: false }] },
    };

    expect(await setNotInStock(store, token, [], { ...later, catalog: gone })).toEqual({
      ok: false,
      reason: "producten niet meer beschikbaar",
    });
  });

  it("meldt als een recept uit de pool is verdwenen, in plaats van te crashen", async () => {
    const { token } = await generate();

    expect(await setNotInStock(store, token, [], { ...later, recipes: [] })).toEqual({
      ok: false,
      reason: "recept niet meer beschikbaar",
    });
  });
});

describe("een crash halverwege een actie", () => {
  it("boekt een bevestiging niet dubbel af als het opslaan van het menu faalt en de klant het opnieuw probeert", async () => {
    const flaky = new FlakyStore();
    const c = await createCustomer(flaky, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
    const generated = await generateMenuFor(flaky, c.id, ctx);
    if (!generated.ok) throw new Error(generated.reason);

    flaky.failNext = "saveMenu";
    await expect(confirmMenu(flaky, generated.token, ctx)).rejects.toThrow("opslag kapot");
    const retry = await confirmMenu(flaky, generated.token, ctx);

    expect(retry.ok).toBe(true);
    const stock = (await flaky.getCustomer(c.id))!.stock;
    const total = (id: string) => stock.filter((e) => e.ingredientId === id).reduce((sum, e) => sum + e.amountLeft, 0);
    expect(total("rijst")).toBe(200);
    expect(total("olie")).toBe(190);
    expect(stock).toHaveLength(2);
    expect((await flaky.getMenu(generated.menu.id))!.confirmedAt).toBeDefined();
  });

  it.each(["saveMenu", "saveCustomer"] as const)(
    "laat de onboarding na een crash in %s niet half achter: een nieuwe poging herrekent het menu",
    async (failing) => {
      const flaky = new FlakyStore();
      const c = await createCustomer(flaky, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
      const generated = await generateMenuFor(flaky, c.id, ctx);
      if (!generated.ok) throw new Error(generated.reason);

      flaky.failNext = failing;
      await expect(completeOnboarding(flaky, generated.token, ["olie"], ctx)).rejects.toThrow("opslag kapot");
      const retry = await completeOnboarding(flaky, generated.token, ["olie"], ctx);

      if (!retry.ok) throw new Error(retry.reason);
      expect((await flaky.getCustomer(c.id))!.onboardingDone).toBe(true);
      expect((await flaky.getCustomer(c.id))!.stock).toEqual([{ ingredientId: "olie", amountLeft: 250, purchasedOn: TODAY }]);
      expect((await flaky.getMenu(generated.menu.id))!.options[0].items).toEqual([{ productId: "101", count: 2 }]);
    },
  );
});

describe("optOut", () => {
  it("zet de toestemming uit zodat er geen WhatsApp-berichten meer gaan", async () => {
    expect(canSendWhatsApp((await store.getCustomer(customer.id))!)).toBe(true);

    await optOut(store, customer.id);

    const saved = (await store.getCustomer(customer.id))!;
    expect(saved.whatsappOptIn).toBe(false);
    expect(saved.whatsappOptInAt).toBeUndefined();
    expect(canSendWhatsApp(saved)).toBe(false);
  });

  it("gooit bij een onbekende klant", async () => {
    await expect(optOut(store, "bestaat-niet")).rejects.toThrow(/niet gevonden/);
  });

  it("canSendWhatsApp weigert ook als alleen het vinkje uit staat, ook al is er nog een tijdstip", async () => {
    const stale = { ...customer, whatsappOptIn: false, whatsappOptInAt: "2026-10-01T00:00:00.000Z" };
    expect(canSendWhatsApp(stale)).toBe(false);
  });
});

describe("aanvullende dekking", () => {
  it("verbruikt bestaande voorraad bij het bevestigen en behoudt de aankoopdatum", async () => {
    await store.saveCustomer({ ...customer, stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(7) }] });
    const { token } = await generate();

    await confirmMenu(store, token, ctx);

    const olie = (await store.getCustomer(customer.id))!.stock.filter((e) => e.ingredientId === "olie");
    expect(olie).toEqual([{ ingredientId: "olie", amountLeft: 190, purchasedOn: daysAgo(7) }]);
  });

  it("negeert namen uit het prototype als ingrediënt", async () => {
    const { token } = await generate();

    const result = await setNotInStock(store, token, ["constructor", "__proto__", "toString"], ctx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.notInStock).toEqual([]);
  });

  it("mag geen WhatsApp sturen met een nummer maar zonder toestemming", async () => {
    const noConsent = await createCustomer(store, { naam: "Nee", telefoon: "+31612345678", whatsappOptIn: false });

    expect(canSendWhatsApp(noConsent)).toBe(false);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import type { EventType } from "../analytics";
import { MemoryStore } from "../store/memory";
import {
  chooseOption,
  completeOnboarding,
  confirmMenu,
  createCustomer,
  deleteCustomerData,
  generateMenuFor,
  resolveMenu,
  saveReview,
  type ServiceContext,
} from "./service";
import { MAX_EVENTS_PER_CUSTOMER } from "./events";
import { answerPriceAccuracy, answerWillingness, recordView } from "./tracking";
import type { Customer } from "./types";

const TODAY = "2026-10-09";
const ing = (naam: string): Ingredient => ({ naam, type: "staple", houdbaarheid: "droog", eenheid: "g" });
const rec = (id: string): Recipe => ({
  id,
  naam: id,
  keuken: "a",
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
const ctx: ServiceContext = {
  recipes: [1, 2, 3, 4].map((n) => rec(`a${n}`)),
  catalog,
  reference: { prijsPerPortie: 7.58, datum: "2026-09-29", bron: "test", portiesPerBox: 6 },
  today: TODAY,
  snapshotDate: "2026-10-08",
};

class NoEventsStore extends MemoryStore {
  async appendEvent(): Promise<void> {
    throw new Error("schijf vol");
  }
}

let store: MemoryStore;
let customer: Customer;
beforeEach(async () => {
  store = new MemoryStore();
  customer = await createCustomer(store, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
});

async function generate(s: MemoryStore = store, id: string = customer.id) {
  const result = await generateMenuFor(s, id, ctx);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const types = async (s: MemoryStore = store): Promise<EventType[]> => (await s.listEvents()).map((e) => e.type);

describe("gebeurtenissen vanuit de service", () => {
  it("legt vast dat er een menu is aangemaakt", async () => {
    const { menu } = await generate();

    expect(await store.listEvents()).toEqual([
      expect.objectContaining({ type: "menu_aangemaakt", customerId: customer.id, menuId: menu.id }),
    ]);
  });

  it("legt elke stap van de klant vast, de bevestiging maar één keer", async () => {
    const { token } = await generate();

    await chooseOption(store, token, 1, TODAY);
    await completeOnboarding(store, token, ["olie"], ctx);
    await saveReview(store, token, { notInStock: [], rejected: [] }, ctx);
    await confirmMenu(store, token, ctx);
    await confirmMenu(store, token, ctx);

    expect(await types()).toEqual([
      "menu_aangemaakt",
      "optie_gekozen",
      "onboarding_klaar",
      "review_opgeslagen",
      "bevestigd",
    ]);
  });

  it("legt een mislukte actie niet vast", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    await chooseOption(store, token, 1, TODAY);

    expect(await types()).toEqual(["menu_aangemaakt", "bevestigd"]);
  });

  it("legt geen bevestiging vast als het menu eerst opnieuw is geprijsd", async () => {
    const early: ServiceContext = { ...ctx, snapshotDate: "2026-10-02" };
    const { token } = await generate(store, customer.id).then(async () => {
      // nieuw menu met oude prijzen: vervang het eerste
      const result = await generateMenuFor(store, customer.id, early, { replace: true });
      if (!result.ok) throw new Error(result.reason);
      return result;
    });

    await confirmMenu(store, token, { ...ctx, today: "2026-10-14", snapshotDate: "2026-10-13" });

    expect(await types()).not.toContain("bevestigd");
  });

  it("laat de service gewoon werken als het vastleggen mislukt", async () => {
    const broken = new NoEventsStore();
    const c = await createCustomer(broken, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
    const { token } = await generate(broken, c.id);

    const result = await confirmMenu(broken, token, ctx);

    expect(result.ok).toBe(true);
  });
});

describe("beperking van gebeurtenissen", () => {
  it("legt dezelfde stap voor hetzelfde menu maar één keer vast", async () => {
    const { token } = await generate();

    await chooseOption(store, token, 1, TODAY);
    await chooseOption(store, token, 0, TODAY);
    await chooseOption(store, token, 1, TODAY);

    expect((await types()).filter((t) => t === "optie_gekozen")).toHaveLength(1);
  });

  it("bewaart bij de betaalpeiling elk antwoord, zodat het laatste antwoord telt", async () => {
    const { token } = await generate();

    await answerWillingness(store, token, "nee", TODAY);
    await answerWillingness(store, token, "5", TODAY);

    expect((await store.listEvents()).filter((e) => e.type === "wtp_antwoord").map((e) => e.detail)).toEqual(["nee", "5"]);
  });

  it("legt na de bovengrens per klant niets meer vast, zodat één token het logboek niet kan opblazen", async () => {
    const { token } = await generate();

    for (let i = 0; i < MAX_EVENTS_PER_CUSTOMER + 20; i++) await answerWillingness(store, token, "5", TODAY);

    expect((await store.listEvents(customer.id)).length).toBe(MAX_EVENTS_PER_CUSTOMER);
  });
});

describe("recordView", () => {
  it("legt het openen van de pagina eenmaal per menu vast", async () => {
    const { token } = await generate();

    await recordView(store, token, TODAY);
    await recordView(store, token, TODAY);

    expect((await types()).filter((t) => t === "pagina_geopend")).toHaveLength(1);
  });

  it("legt niets vast en gooit niet bij een ongeldig of verlopen token", async () => {
    const { token } = await generate();

    await recordView(store, "nonsens", TODAY);
    await recordView(store, token, "2026-10-20");

    expect(await types()).toEqual(["menu_aangemaakt"]);
  });
});

describe("answerWillingness", () => {
  it("legt een toegestaan antwoord vast met het menu en de klant", async () => {
    const { token, menu } = await generate();

    expect(await answerWillingness(store, token, "5", TODAY)).toEqual({ ok: true });

    expect(await store.listEvents(customer.id)).toContainEqual(
      expect.objectContaining({ type: "wtp_antwoord", detail: "5", menuId: menu.id }),
    );
  });

  it("weigert een antwoord dat niet in de lijst staat, zodat er geen vrije tekst in de opslag komt", async () => {
    const { token } = await generate();

    expect(await answerWillingness(store, token, "<script>", TODAY)).toEqual({ ok: false, reason: "ongeldig antwoord" });
    expect(await types()).toEqual(["menu_aangemaakt"]);
  });

  it("geeft de reden terug bij een ongeldig of verlopen token", async () => {
    const { token } = await generate();

    expect(await answerWillingness(store, "nonsens", "5", TODAY)).toEqual({ ok: false, reason: "ongeldig" });
    expect(await answerWillingness(store, token, "5", "2026-10-20")).toEqual({ ok: false, reason: "verlopen" });
  });
});

describe("deleteCustomerData", () => {
  it("verwijdert klant, menu's en gebeurtenissen; de link werkt daarna niet meer", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);
    const other = await createCustomer(store, { naam: "Ander", whatsappOptIn: false });
    await generate(store, other.id);

    expect(await deleteCustomerData(store, customer.id)).toBe(true);

    expect(await store.getCustomer(customer.id)).toBeNull();
    expect(await store.listMenus(customer.id)).toEqual([]);
    expect(await store.listEvents(customer.id)).toEqual([]);
    expect(await resolveMenu(store, token, TODAY)).toEqual({ status: "ongeldig" });
    expect(await store.getCustomer(other.id)).not.toBeNull();
    expect((await store.listEvents(other.id)).length).toBeGreaterThan(0);
  });

  it("geeft false voor een onbekende klant", async () => {
    expect(await deleteCustomerData(store, "bestaat-niet")).toBe(false);
  });
});

describe("antwoord op de vraag of het bedrag klopte", () => {
  it("kan pas na het bevestigen, want dan pas heeft de klant het AH-bedrag gezien", async () => {
    const { token } = await generate();

    const result = await answerPriceAccuracy(store, token, "klopt", undefined, TODAY);

    expect(result).toEqual({ ok: false, reason: "nog niet bevestigd" });
    expect(await types()).not.toContain("prijs_antwoord");
  });

  it("legt het antwoord vast samen met het bedrag dat wij noemden", async () => {
    const { token, menu } = await generate();
    await confirmMenu(store, token, ctx);

    const result = await answerPriceAccuracy(store, token, "klopt", undefined, TODAY);

    expect(result).toEqual({ ok: true });
    const events = (await store.listEvents()).filter((e) => e.type === "prijs_antwoord");
    expect(events).toHaveLength(1);
    expect(events[0].detail).toBe(`klopt||${menu.options[menu.chosen].cost}`);
  });

  it("neemt het bedrag uit AH over, ook met een komma", async () => {
    const { token, menu } = await generate();
    await confirmMenu(store, token, ctx);

    await answerPriceAccuracy(store, token, "iets-anders", "18,40", TODAY);

    const event = (await store.listEvents()).find((e) => e.type === "prijs_antwoord");
    expect(event?.detail).toBe(`iets-anders|18.4|${menu.options[menu.chosen].cost}`);
  });

  it("weigert een onbekend antwoord", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    expect(await answerPriceAccuracy(store, token, "misschien", undefined, TODAY)).toEqual({
      ok: false,
      reason: "ongeldig antwoord",
    });
  });

  it("weigert een bedrag dat geen bedrag is", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    for (const bad of ["abc", "-5", "0", "100000", "1e3", "12,345"]) {
      expect(await answerPriceAccuracy(store, token, "klopt", bad, TODAY), bad).toEqual({
        ok: false,
        reason: "ongeldig bedrag",
      });
    }
  });

  it("behandelt een leeg bedrag als geen bedrag", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    expect(await answerPriceAccuracy(store, token, "klopt", "  ", TODAY)).toEqual({ ok: true });
  });

  it("bewaart elk antwoord, zodat het laatste telt", async () => {
    const { token } = await generate();
    await confirmMenu(store, token, ctx);

    await answerPriceAccuracy(store, token, "klopt", undefined, TODAY);
    await answerPriceAccuracy(store, token, "veel-anders", "30", TODAY);

    expect((await types()).filter((t) => t === "prijs_antwoord")).toHaveLength(2);
  });

  it("weigert een ongeldig token", async () => {
    expect(await answerPriceAccuracy(store, "nep", "klopt", undefined, TODAY)).toMatchObject({ ok: false });
  });
});

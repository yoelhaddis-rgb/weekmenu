import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AppEvent } from "../analytics";
import type { Customer, WeeklyMenu } from "../weekly/types";
import { FileStore } from "./file";
import { MemoryStore } from "./memory";
import type { Store } from "./types";

const customer = (id: string, over: Partial<Customer> = {}): Customer => ({
  id,
  naam: `Klant ${id}`,
  whatsappOptIn: true,
  onboardingDone: false,
  stock: [],
  history: [],
  createdAt: "2026-10-01T10:00:00.000Z",
  ...over,
});

const menu = (id: string, customerId: string, weekOf: string, over: Partial<WeeklyMenu> = {}): WeeklyMenu => ({
  id,
  customerId,
  weekOf,
  validUntil: "2026-10-15",
  tokenHash: `hash-${id}`,
  keuken: "a",
  snapshotDate: "2026-10-08",
  options: [],
  chosen: 0,
  notInStock: [],
  rejected: [],
  createdAt: "2026-10-09T10:00:00.000Z",
  ...over,
});

const event = (id: string, customerId: string, at: string, over: Partial<AppEvent> = {}): AppEvent => ({
  id,
  customerId,
  type: "pagina_geopend",
  at,
  ...over,
});

const stores: Array<[string, () => Store]> = [
  ["geheugen", () => new MemoryStore()],
  ["bestand", () => new FileStore(mkdtempSync(join(tmpdir(), "weekmenu-store-")))],
];

describe.each(stores)("Store (%s)", (_name, make) => {
  it("geeft null voor een onbekende klant of menu", async () => {
    const store = make();

    expect(await store.getCustomer("nee")).toBeNull();
    expect(await store.getMenu("nee")).toBeNull();
    expect(await store.getMenuByTokenHash("nee")).toBeNull();
  });

  it("bewaart en vindt een klant, en laat een bestaande klant overschrijven", async () => {
    const store = make();
    await store.saveCustomer(customer("c1"));
    await store.saveCustomer(customer("c1", { naam: "Nieuwe naam" }));

    expect((await store.getCustomer("c1"))?.naam).toBe("Nieuwe naam");
    expect(await store.listCustomers()).toHaveLength(1);
  });

  it("geeft kopieën terug: wijzigen van het resultaat verandert de opslag niet", async () => {
    const store = make();
    await store.saveCustomer(customer("c1"));

    const found = (await store.getCustomer("c1"))!;
    found.naam = "Gewijzigd";
    found.stock.push({ ingredientId: "x", amountLeft: 1, purchasedOn: "2026-10-01" });

    const again = (await store.getCustomer("c1"))!;
    expect(again.naam).toBe("Klant c1");
    expect(again.stock).toEqual([]);
  });

  it("vindt een menu op id en op tokenhash", async () => {
    const store = make();
    await store.saveMenu(menu("m1", "c1", "2026-10-09"));

    expect((await store.getMenu("m1"))?.id).toBe("m1");
    expect((await store.getMenuByTokenHash("hash-m1"))?.id).toBe("m1");
  });

  it("geeft de menu's van één klant terug, nieuwste week eerst", async () => {
    const store = make();
    await store.saveMenu(menu("m1", "c1", "2026-10-02"));
    await store.saveMenu(menu("m2", "c1", "2026-10-09"));
    await store.saveMenu(menu("m3", "c2", "2026-10-09"));

    const list = await store.listMenus("c1");
    expect(list.map((m) => m.id)).toEqual(["m2", "m1"]);
  });

  it("overschrijft een menu met hetzelfde id", async () => {
    const store = make();
    await store.saveMenu(menu("m1", "c1", "2026-10-09"));
    await store.saveMenu(menu("m1", "c1", "2026-10-09", { chosen: 2 }));

    expect((await store.getMenu("m1"))?.chosen).toBe(2);
    expect(await store.listMenus("c1")).toHaveLength(1);
  });

  it("geeft ook een menu als kopie terug", async () => {
    const store = make();
    await store.saveMenu(menu("m1", "c1", "2026-10-09"));

    const found = (await store.getMenu("m1"))!;
    found.notInStock.push("olie");
    found.chosen = 2;

    const again = (await store.getMenu("m1"))!;
    expect(again.notInStock).toEqual([]);
    expect(again.chosen).toBe(0);
  });

  it("behandelt id's als gewone tekst: namen uit het prototype bestaan niet", async () => {
    const store = make();

    expect(await store.getCustomer("constructor")).toBeNull();
    expect(await store.getMenu("__proto__")).toBeNull();
    expect(await store.getMenuByTokenHash("toString")).toBeNull();
  });

  it("weigert onveilige id's bij het opslaan", async () => {
    const store = make();

    for (const id of ["__proto__", "constructor", "prototype", "", "a/b", "..", "a".repeat(101)]) {
      await expect(store.saveCustomer(customer(id)), id).rejects.toThrow("id");
      await expect(store.saveMenu(menu(id, "c1", "2026-10-09")), id).rejects.toThrow("id");
    }
  });

  it("weigert twee verschillende menu's met dezelfde tokenhash", async () => {
    const store = make();
    await store.saveMenu(menu("m1", "c1", "2026-10-09", { tokenHash: "dubbel" }));

    await expect(store.saveMenu(menu("m2", "c2", "2026-10-09", { tokenHash: "dubbel" }))).rejects.toThrow("tokenhash");
    await expect(store.saveMenu(menu("m1", "c1", "2026-10-09", { tokenHash: "dubbel", chosen: 1 }))).resolves.toBeUndefined();
  });

  it("bewaart gebeurtenissen en geeft ze oudste eerst terug, per klant of voor iedereen", async () => {
    const store = make();
    await store.saveCustomer(customer("a"));
    await store.saveCustomer(customer("b"));
    await store.appendEvent(event("e2", "a", "2026-10-09T12:00:00.000Z"));
    await store.appendEvent(event("e1", "a", "2026-10-09T10:00:00.000Z", { menuId: "m1" }));
    await store.appendEvent(event("e3", "b", "2026-10-09T11:00:00.000Z"));

    expect((await store.listEvents()).map((e) => e.id)).toEqual(["e1", "e3", "e2"]);
    expect((await store.listEvents("a")).map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(await store.listEvents("niemand")).toEqual([]);
  });

  it("geeft gebeurtenissen als kopie terug en weigert onveilige id's", async () => {
    const store = make();
    await store.saveCustomer(customer("a"));
    await store.appendEvent(event("e1", "a", "2026-10-09T10:00:00.000Z"));
    (await store.listEvents())[0].type = "bevestigd";

    expect((await store.listEvents())[0].type).toBe("pagina_geopend");
    await expect(store.appendEvent(event("../x", "a", "2026-10-09T10:00:00.000Z"))).rejects.toThrow();
  });

  it("verwijdert met de klant ook zijn gebeurtenissen", async () => {
    const store = make();
    await store.saveCustomer(customer("a"));
    await store.saveCustomer(customer("b"));
    await store.appendEvent(event("e1", "a", "2026-10-09T10:00:00.000Z"));
    await store.appendEvent(event("e2", "b", "2026-10-09T10:00:00.000Z"));

    await store.deleteCustomer("a");

    expect((await store.listEvents()).map((e) => e.id)).toEqual(["e2"]);
  });

  it("weigert een gebeurtenis voor een klant die niet (meer) bestaat, zodat verwijderen geen wees-gebeurtenis achterlaat", async () => {
    const store = make();
    await expect(store.appendEvent(event("e1", "nooit", "2026-10-09T10:00:00.000Z"))).rejects.toThrow(/niet gevonden/);

    await store.saveCustomer(customer("a"));
    await store.deleteCustomer("a");
    await expect(store.appendEvent(event("e2", "a", "2026-10-09T10:00:00.000Z"))).rejects.toThrow(/niet gevonden/);
    expect(await store.listEvents()).toEqual([]);
  });

  it("verwijdert een klant met al zijn menu's en laat andere klanten ongemoeid", async () => {
    const store = make();
    await store.saveCustomer(customer("a"));
    await store.saveCustomer(customer("b"));
    await store.saveMenu(menu("m1", "a", "2026-10-02"));
    await store.saveMenu(menu("m2", "a", "2026-10-09"));
    await store.saveMenu(menu("m3", "b", "2026-10-09"));

    expect(await store.deleteCustomer("a")).toBe(true);

    expect(await store.getCustomer("a")).toBeNull();
    expect(await store.listMenus("a")).toEqual([]);
    expect(await store.getMenuByTokenHash("hash-m1")).toBeNull();
    expect(await store.getCustomer("b")).not.toBeNull();
    expect((await store.listMenus("b")).map((m) => m.id)).toEqual(["m3"]);
  });

  it("geeft false bij het verwijderen van een onbekende klant, ook de tweede keer", async () => {
    const store = make();
    await store.saveCustomer(customer("a"));

    expect(await store.deleteCustomer("a")).toBe(true);
    expect(await store.deleteCustomer("a")).toBe(false);
    expect(await store.deleteCustomer("constructor")).toBe(false);
  });

  it("maakt een verwijdering af als er menu's zijn maar de klant al weg is", async () => {
    const store = make();
    await store.saveMenu(menu("m1", "a", "2026-10-09"));

    expect(await store.deleteCustomer("a")).toBe(false);
    expect(await store.listMenus("a")).toEqual([]);
  });

  it("houdt gelijktijdige schrijfacties bij elkaar", async () => {
    const store = make();
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.saveCustomer(customer(`c${i}`))));

    expect(await store.listCustomers()).toHaveLength(20);
  });
});

describe("FileStore", () => {
  it("bewaart gegevens tussen twee instanties", async () => {
    const dir = mkdtempSync(join(tmpdir(), "weekmenu-store-"));
    await new FileStore(dir).saveCustomer(customer("c1"));
    await new FileStore(dir).saveMenu(menu("m1", "c1", "2026-10-09"));

    const second = new FileStore(dir);
    expect((await second.getCustomer("c1"))?.id).toBe("c1");
    expect((await second.getMenuByTokenHash("hash-m1"))?.id).toBe("m1");
  });
});

describe("FileStore met meerdere instanties op dezelfde map", () => {
  it("verliest geen gegevens als twee instanties tegelijk schrijven", async () => {
    const dir = mkdtempSync(join(tmpdir(), "weekmenu-store-"));
    const a = new FileStore(dir);
    const b = new FileStore(dir);

    await Promise.all([
      ...Array.from({ length: 15 }, (_, i) => a.saveCustomer(customer(`a${i}`))),
      ...Array.from({ length: 15 }, (_, i) => b.saveCustomer(customer(`b${i}`))),
    ]);

    expect(await a.listCustomers()).toHaveLength(30);
  });
});

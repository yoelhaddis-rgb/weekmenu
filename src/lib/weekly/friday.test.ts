import { describe, expect, it } from "vitest";
import type { Catalog } from "../algorithm/types";
import { loadCatalog, loadRecipes, loadReference } from "../data";
import { MemoryStore } from "../store/memory";
import { runFridayJob } from "./friday";
import { confirmMenu, createCustomer, getMenuView, optOut, type ServiceContext } from "./service";

const TODAY = "2026-10-09";
const ctx = (overrides: Partial<ServiceContext> = {}): ServiceContext => ({
  recipes: loadRecipes(),
  catalog: loadCatalog(TODAY),
  reference: loadReference(),
  today: TODAY,
  snapshotDate: "2026-10-08",
  ...overrides,
});
/** Dezelfde catalogus, maar alle producten voor het laatst gezien op `date`. */
const seenOn = (catalog: Catalog, date: string): Catalog => ({
  ...catalog,
  products: Object.fromEntries(
    Object.entries(catalog.products).map(([id, list]) => [id, list.map((p) => ({ ...p, seen: date }))]),
  ),
});
const BASE = "https://weekmenu.example";
const phone = (n: number) => `+3161234567${n}`;

describe("runFridayJob", () => {
  it("maakt voor een klant met toestemming een bericht met een werkende link", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "Sanne de Vries", telefoon: phone(1), whatsappOptIn: true });

    const [entry] = await runFridayJob(store, ctx(), BASE);

    expect(entry.status).toBe("bericht");
    expect(entry.telefoon).toBe(phone(1));
    expect(entry.message).toContain("Hoi Sanne!");
    expect(entry.message).toContain(entry.link!);
    expect(entry.link).toMatch(/^https:\/\/weekmenu\.example\/menu\/[A-Za-z0-9_-]+$/);

    const token = decodeURIComponent(entry.link!.split("/menu/")[1]);
    const view = await getMenuView(store, token, TODAY);
    expect(view.status).toBe("ok");
  });

  it("slaat klanten zonder toestemming over en maakt voor hen geen menu", async () => {
    const store = new MemoryStore();
    const customer = await createCustomer(store, { naam: "Jan", whatsappOptIn: false });

    const [entry] = await runFridayJob(store, ctx(), BASE);

    expect(entry).toMatchObject({ customerId: customer.id, status: "overgeslagen", reden: "geen toestemming voor WhatsApp" });
    expect(entry.message).toBeUndefined();
    expect(await store.listMenus(customer.id)).toEqual([]);
  });

  it("maakt een tweede run op dezelfde dag geen tweede menu", async () => {
    const store = new MemoryStore();
    const customer = await createCustomer(store, { naam: "Sanne", telefoon: phone(1), whatsappOptIn: true });
    await runFridayJob(store, ctx(), BASE);

    const [entry] = await runFridayJob(store, ctx(), BASE);

    expect(entry).toMatchObject({ status: "overgeslagen", reden: "er is al een menu voor deze week" });
    expect(await store.listMenus(customer.id)).toHaveLength(1);
  });

  it("maakt met replace een nieuw bericht en laat het oude menu vervallen", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "Sanne", telefoon: phone(1), whatsappOptIn: true });
    const [first] = await runFridayJob(store, ctx(), BASE);

    const [second] = await runFridayJob(store, ctx(), BASE, { replace: true });

    expect(second.status).toBe("bericht");
    expect(second.link).not.toBe(first.link);
    const oldToken = decodeURIComponent(first.link!.split("/menu/")[1]);
    expect((await getMenuView(store, oldToken, TODAY)).status).toBe("vervangen");
  });

  it("meldt een fout bij verouderde prijzen en stuurt dan geen bericht", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "Sanne", telefoon: phone(1), whatsappOptIn: true });

    const [entry] = await runFridayJob(store, ctx({ catalog: seenOn(loadCatalog(TODAY), "2026-09-01"), snapshotDate: "2026-09-01" }), BASE);

    expect(entry.status).toBe("fout");
    expect(entry.reden).toBeTruthy();
    expect(entry.message).toBeUndefined();
  });

  it("verwerkt alle klanten, ook als er één mislukt", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "A", telefoon: phone(1), whatsappOptIn: true });
    await createCustomer(store, { naam: "B", whatsappOptIn: false });
    await createCustomer(store, { naam: "C", telefoon: phone(3), whatsappOptIn: true });

    const entries = await runFridayJob(store, ctx(), BASE);

    expect(entries.map((e) => e.status).sort()).toEqual(["bericht", "bericht", "overgeslagen"]);
  });

  it("weigert een basis-URL die geen geldige http(s)-URL is", async () => {
    const store = new MemoryStore();
    await expect(runFridayJob(store, ctx(), "weekmenu.example")).rejects.toThrow(/WEEKMENU_BASE_URL/);
    await expect(runFridayJob(store, ctx(), "javascript:alert(1)")).rejects.toThrow(/WEEKMENU_BASE_URL/);
  });

  it("geeft elk resultaat meteen door via onEntry, zodat een crash halverwege geen berichten kwijtmaakt", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "A", telefoon: phone(1), whatsappOptIn: true });
    await createCustomer(store, { naam: "B", telefoon: phone(2), whatsappOptIn: true });
    const seen: string[] = [];

    const entries = await runFridayJob(store, ctx(), BASE, { onEntry: (e) => seen.push(e.naam) });

    expect(seen).toEqual(entries.map((e) => e.naam));
    expect(seen).toHaveLength(2);
  });

  it("verwerkt met customerId alleen die ene klant", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "A", telefoon: phone(1), whatsappOptIn: true });
    const b = await createCustomer(store, { naam: "B", telefoon: phone(2), whatsappOptIn: true });

    const entries = await runFridayJob(store, ctx(), BASE, { customerId: b.id });

    expect(entries.map((e) => e.naam)).toEqual(["B"]);
    expect(await store.listMenus((await store.listCustomers()).find((c) => c.naam === "A")!.id)).toEqual([]);
  });

  it("meldt een onbekende customerId als fout in plaats van stilletjes niets te doen", async () => {
    const store = new MemoryStore();
    await expect(runFridayJob(store, ctx(), BASE, { customerId: "bestaat-niet" })).rejects.toThrow(/niet gevonden/);
  });

  it("noemt een klant die zich heeft afgemeld 'geen toestemming' en een klant zonder nummer 'geen geldig telefoonnummer'", async () => {
    const store = new MemoryStore();
    const gone = await createCustomer(store, { naam: "Weg", telefoon: phone(1), whatsappOptIn: true });
    await optOut(store, gone.id);
    const noPhone = await createCustomer(store, { naam: "Zonder", whatsappOptIn: false });
    await store.saveCustomer({ ...noPhone, whatsappOptIn: true, whatsappOptInAt: "2026-10-01T00:00:00.000Z" });

    const entries = await runFridayJob(store, ctx(), BASE);

    const reasons = Object.fromEntries(entries.map((e) => [e.naam, e.reden]));
    expect(reasons).toEqual({ Weg: "geen toestemming voor WhatsApp", Zonder: "geen geldig telefoonnummer" });
  });

  it("behandelt een al bevestigd menu bij --replace als overgeslagen, niet als fout", async () => {
    const store = new MemoryStore();
    await createCustomer(store, { naam: "Sanne", telefoon: phone(1), whatsappOptIn: true });
    const [first] = await runFridayJob(store, ctx(), BASE);
    const token = decodeURIComponent(first.link!.split("/menu/")[1]);
    await confirmMenu(store, token, ctx());

    const [entry] = await runFridayJob(store, ctx(), BASE, { replace: true });

    expect(entry.status).toBe("overgeslagen");
    expect(entry.reden).toContain("al bevestigd");
  });
});

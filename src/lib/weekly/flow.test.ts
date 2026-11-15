import { describe, expect, it } from "vitest";
import { addDays } from "../algorithm/dates";
import type { Catalog } from "../algorithm/types";
import { loadCatalog, loadIngredients, loadRecipes, loadReference } from "../data";
import { MemoryStore } from "../store/memory";
import { coldStartChecklist } from "./coldstart";
import {
  completeOnboarding,
  confirmMenu,
  createCustomer,
  generateMenuFor,
  type ServiceContext,
} from "./service";

const FIRST_FRIDAY = "2026-10-09";

const seenOn = (catalog: Catalog, date: string): Catalog => ({
  ...catalog,
  products: Object.fromEntries(
    Object.entries(catalog.products).map(([id, list]) => [id, list.map((p) => ({ ...p, seen: date }))]),
  ),
});

/** Draait een aantal weken achter elkaar op de echte data; de prijssnapshot wordt elke week 'ververst'. */
async function simulate(weeks: number, options: { confirm: boolean; onboarding: boolean }) {
  const store = new MemoryStore();
  const recipes = loadRecipes();
  const customer = await createCustomer(store, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
  const costs: number[] = [];
  const keukens: string[] = [];

  for (let week = 0; week < weeks; week++) {
    const today = addDays(FIRST_FRIDAY, week * 7);
    const ctx: ServiceContext = {
      recipes,
      // De prijzen worden elke week 'ververst': alle producten zijn gisteren gezien.
      catalog: seenOn(loadCatalog(today), addDays(today, -1)),
      reference: loadReference(),
      today,
      snapshotDate: addDays(today, -1),
    };
    const result = await generateMenuFor(store, customer.id, ctx);
    if (!result.ok) throw new Error(`week ${week}: ${result.reason}`);

    let menu = result.menu;
    if (week === 0 && options.onboarding) {
      const checklist = coldStartChecklist(recipes, loadIngredients());
      const onboarded = await completeOnboarding(store, result.token, checklist, ctx);
      if (!onboarded.ok) throw new Error(onboarded.reason);
      menu = onboarded.menu;
    }
    costs.push(menu.options[menu.chosen].cost);
    keukens.push(menu.keuken);
    if (options.confirm) {
      const confirmed = await confirmMenu(store, result.token, ctx);
      if (!confirmed.ok) throw new Error(confirmed.reason);
    }
  }
  return { costs, keukens, total: costs.reduce((a, b) => a + b, 0) };
}

describe("de hele keten op de echte data", () => {
  it("levert 4 weken achter elkaar een menu met hoogstens 2 keukens", async () => {
    const run = await simulate(4, { confirm: true, onboarding: false });

    expect(run.costs.every((cost) => cost > 0)).toBe(true);
    expect(run.keukens).toHaveLength(4);
    for (const k of run.keukens) expect(k.split(" en ").length).toBeLessThanOrEqual(2);
  });

  it("is over 4 weken goedkoper met het voorraadmodel dan wanneer elke week alles opnieuw wordt gekocht", async () => {
    const withStock = await simulate(4, { confirm: true, onboarding: false });
    const withoutStock = await simulate(4, { confirm: false, onboarding: false });

    expect(withStock.total).toBeLessThan(withoutStock.total);
  });

  it("maakt de eerste week goedkoper als de klant de staples uit de cold-start-checklist al in huis heeft", async () => {
    const cold = await simulate(1, { confirm: false, onboarding: false });
    const warm = await simulate(1, { confirm: false, onboarding: true });

    expect(warm.costs[0]).toBeLessThan(cold.costs[0]);
  });
});

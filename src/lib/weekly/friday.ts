import type { Store } from "../store/types";
import { menuLink } from "./links";
import { buildWeeklyMessage } from "./message";
import { generateMenuFor, whatsAppBlocker, type ServiceContext } from "./service";

export interface JobEntry {
  customerId: string;
  naam: string;
  status: "bericht" | "overgeslagen" | "fout";
  /** Waarom overgeslagen of mislukt. */
  reden?: string;
  telefoon?: string;
  message?: string;
  link?: string;
  warnings: string[];
}

/** Normale situaties, geen fouten: er ligt al een menu, of het menu is al bevestigd en blijft dus staan. */
const SKIP_REASONS = ["er is al een menu", "het menu van deze week is al bevestigd"];

function assertBaseUrl(baseUrl: string): void {
  let protocol: string | null = null;
  try {
    protocol = new URL(baseUrl).protocol;
  } catch {
    // valt hieronder onder dezelfde melding
  }
  if (protocol !== "https:" && protocol !== "http:") {
    throw new Error(`WEEKMENU_BASE_URL moet een volledige http(s)-URL zijn, bijvoorbeeld https://weekmenu.nl (kreeg "${baseUrl}")`);
  }
}

/**
 * De vrijdagjob: maakt voor elke klant met WhatsApp-toestemming een menu en het bericht dat verstuurd moet worden.
 * Verstuurt zelf niets. De link met het token bestaat alleen in dit resultaat (we bewaren alleen de hash),
 * dus bewaar of verstuur het bericht meteen; kwijt? Draai opnieuw met `replace`.
 */
export async function runFridayJob(
  store: Store,
  ctx: ServiceContext,
  baseUrl: string,
  options: { replace?: boolean; customerId?: string; onEntry?: (entry: JobEntry) => void } = {},
): Promise<JobEntry[]> {
  assertBaseUrl(baseUrl);
  const recipeNames = new Map(ctx.recipes.map((r) => [r.id, r.naam]));
  const entries: JobEntry[] = [];
  const add = (entry: JobEntry) => {
    entries.push(entry);
    options.onEntry?.(entry);
  };

  let customers = await store.listCustomers();
  if (options.customerId !== undefined) {
    customers = customers.filter((c) => c.id === options.customerId);
    if (customers.length === 0) throw new Error(`klant "${options.customerId}" niet gevonden`);
  }

  for (const customer of customers) {
    const base = { customerId: customer.id, naam: customer.naam, warnings: [] as string[] };
    const blocked = whatsAppBlocker(customer);
    if (blocked) {
      add({ ...base, status: "overgeslagen", reden: blocked });
      continue;
    }
    try {
      const result = await generateMenuFor(store, customer.id, ctx, { replace: options.replace });
      if (!result.ok) {
        const skipped = SKIP_REASONS.some((reason) => result.reason.startsWith(reason));
        add({ ...base, status: skipped ? "overgeslagen" : "fout", reden: result.reason });
        continue;
      }
      const { menu, token } = result;
      const best = menu.options[menu.chosen];
      const link = menuLink(baseUrl, token);
      add({
        ...base,
        status: "bericht",
        telefoon: customer.telefoon,
        link,
        warnings: result.problems.map((p) => p.bericht),
        message: buildWeeklyMessage({
          voornaam: customer.naam.split(/\s+/)[0],
          keuken: menu.keuken,
          recipeNames: best.recipeIds.map((id) => recipeNames.get(id) ?? id),
          cost: best.cost,
          savings: best.savings,
          link,
          validUntil: menu.validUntil,
          priceDate: best.priceDate ?? menu.snapshotDate,
          nothingToBuy: best.url === null,
        }),
      });
    } catch (error) {
      add({ ...base, status: "fout", reden: (error as Error).message });
    }
  }
  return entries;
}

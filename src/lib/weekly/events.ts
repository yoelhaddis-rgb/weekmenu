import { randomUUID } from "node:crypto";
import type { EventType } from "../analytics";
import type { Store } from "../store/types";

/** Zoveel gebeurtenissen bewaren we per klant; daarna negeren we nieuwe, zodat één token het logboek niet kan opblazen. */
export const MAX_EVENTS_PER_CUSTOMER = 500;

/** Antwoorden op een vraag: elk antwoord wordt bewaard en het laatste telt. */
const REPEATABLE: ReadonlySet<EventType> = new Set(["wtp_antwoord", "prijs_antwoord"]);

/**
 * Legt een stap vast, eenmaal per stap per menu (behalve antwoorden op een vraag: het laatste antwoord telt). Analytics mag een klant nooit in de weg zitten: een fout hier wordt genegeerd. */
export async function track(
  store: Store,
  customerId: string,
  menuId: string | undefined,
  type: EventType,
  detail?: string,
): Promise<void> {
  try {
    const existing = await store.listEvents(customerId);
    if (existing.length >= MAX_EVENTS_PER_CUSTOMER) return;
    if (!REPEATABLE.has(type) && existing.some((e) => e.type === type && e.menuId === menuId)) return;
    await store.appendEvent({
      id: randomUUID(),
      customerId,
      ...(menuId !== undefined && { menuId }),
      type,
      at: new Date().toISOString(),
      ...(detail !== undefined && { detail }),
    });
  } catch {
    // bewust genegeerd
  }
}

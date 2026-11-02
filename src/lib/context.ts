import { loadCatalog, loadRecipes, loadReference, snapshotInfo } from "./data";
import type { ServiceContext } from "./weekly/service";

/** De kalenderdatum in Amsterdam (YYYY-MM-DD), zodat een menu rond middernacht niet op de verkeerde dag valt. */
export function todayInAmsterdam(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Alles wat de service nodig heeft: recepten, prijzen, referentieprijs, datum en de datum van de prijssnapshot. */
export function loadContext(today: string = todayInAmsterdam()): ServiceContext {
  return {
    recipes: loadRecipes(),
    catalog: loadCatalog(today),
    reference: loadReference(),
    today,
    snapshotDate: snapshotInfo().datum,
  };
}

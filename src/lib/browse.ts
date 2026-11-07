import { MAX_RECIPES_PER_MENU } from "./algorithm/select";

export interface BrowseFilter {
  /** Alleen deze keuken tonen, of null voor alle. */
  keuken: string | null;
  vegetarisch: boolean;
}

interface Browsable {
  keuken: string;
  vegetarisch: boolean;
}

/** De recepten die bij het filter passen, in dezelfde volgorde. */
export function filterRecipes<T extends Browsable>(recipes: T[], filter: BrowseFilter): T[] {
  return recipes.filter((r) => (filter.keuken === null || r.keuken === filter.keuken) && (!filter.vegetarisch || r.vegetarisch));
}

/** Hoeveel recepten elke keuken heeft (met het vegetarisch-filter erbij), alfabetisch; een keuken zonder aanbod blijft op 0 staan. */
export function kitchenCounts(recipes: Browsable[], vegetarisch: boolean): { keuken: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of recipes) counts.set(r.keuken, (counts.get(r.keuken) ?? 0) + (!vegetarisch || r.vegetarisch ? 1 : 0));
  return [...counts].map(([keuken, count]) => ({ keuken, count })).sort((a, b) => a.keuken.localeCompare(b.keuken));
}

/**
 * Zet een gerecht aan of uit in de keuze. Zit de keuze vol (`max`) dan voegen we niets toe en melden we dat;
 * weghalen kan altijd. De invoer blijft ongewijzigd.
 */
export function toggleSelection(ids: string[], id: string, max: number = MAX_RECIPES_PER_MENU): { ids: string[]; full: boolean } {
  if (ids.includes(id)) return { ids: ids.filter((x) => x !== id), full: false };
  if (ids.length >= max) return { ids: [...ids], full: true };
  return { ids: [...ids, id], full: false };
}

/** Of een filterwissel andere kaarten (of een andere volgorde) toont; zo niet, dan hoeft er niets te bewegen. */
export function visibleIdsChanged(before: string[], after: string[]): boolean {
  return before.length !== after.length || before.some((id, i) => id !== after[i]);
}

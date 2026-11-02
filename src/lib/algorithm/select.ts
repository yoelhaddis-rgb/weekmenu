import { aggregateNeeds, NoProductsError, planBasket } from "./basket";
import { daysBetween } from "./dates";
import { applyStock, type Coverage, type StockEntry } from "./pantry";
import type { Basket, Catalog, Recipe } from "./types";

export interface HistoryEntry {
  /** ISO-datum (YYYY-MM-DD) van de vrijdag waarop dit menu is voorgesteld. */
  weekOf: string;
  keuken: string;
  recipeIds: string[];
}

export interface Combo {
  recipeIds: string[];
  basket: Basket;
  remainingNeeds: Record<string, number>;
  coverage: Coverage[];
}

export interface WeekMenu {
  /** De keuken(s) van dit menu, de keuken met de meeste recepten eerst, bijvoorbeeld "grieks" of "grieks en mexicaans". */
  keuken: string;
  best: Combo;
  /** Maximaal 2 alternatieven binnen de marge van de beste score. */
  alternatives: Combo[];
}

export interface SelectInput {
  recipes: Recipe[];
  catalog: Catalog;
  history: HistoryEntry[];
  stock: StockEntry[];
  /** ISO-datum (YYYY-MM-DD). */
  today: string;
  /** Marge ten opzichte van de beste score voor alternatieven (standaard 0,15). */
  margin?: number;
  /**
   * De datum waartegen we de geschiedenis meten (4-wekenuitsluiting en variatie), standaard `today`.
   * Bij het opnieuw samenstellen van een menu eerder in de week is dat de datum van dat menu; voorraad blijft op `today`.
   */
  historyDate?: string;
  /** Hoeveel verschillende keukens één menu mag hebben (standaard 2). Een keuze in `cuisines` gaat hier voor. */
  maxCuisines?: number;
  /**
   * Keuze van de klant: één keuken = alleen recepten daaruit; twee keukens = in elk menu komen beide voor.
   * Leeg of weggelaten: geen voorkeur. Meer dan twee, of dezelfde keuken twee keer, is een fout.
   */
  cuisines?: string[];
  /** Hoeveel recepten het menu heeft, van 2 tot 6 (standaard 3). */
  recipesPerMenu?: number;
}

/** "Afgelopen 4 weken": bij een wekelijkse cadans ligt het 4e vorige menu precies 28 dagen terug en telt dus mee. */
const RECENT_DAYS = 28;
/** Een menu heeft standaard 3 recepten; de klant kiest er 2 tot 6. */
export const DEFAULT_RECIPES_PER_MENU = 3;
export const MIN_RECIPES_PER_MENU = 2;
export const MAX_RECIPES_PER_MENU = 6;
/** Tot en met dit aantal recepten, of bij een kleine pool, zoeken we alle combinaties door; daarboven de gerichte zoekmethode. */
const EXACT_MAX_SIZE = 4;
const EXACT_MAX_POOL = 20;
const BEAM_WIDTH = 150;
const MAX_ALTERNATIVES = 2;
const DEFAULT_MARGIN = 0.15;
const DEFAULT_MAX_CUISINES = 2;
/** Zoveel dagen terug telt het vorige menu mee voor de variatie (bij een wekelijkse cadans is dat vorige week). */
const VARIETY_DAYS = 10;
/** Straf in euro per recept uit een keuken van het vorige menu: een voorkeur voor afwisseling, geen verbod. */
export const VARIETY_PENALTY_EUR = 0.75;
/** Ondergrens voor de marge in euro, zodat alternatieven ook bestaan als de beste score bijna 0 is. */
const MIN_MARGIN_EUR = 0.5;

/** Het mandje van één gekozen combinatie van recepten, rekening houdend met voorraad. */
export function evaluateCombo(
  group: Recipe[],
  catalog: Catalog,
  stock: StockEntry[],
  today: string,
): Combo {
  const needs = aggregateNeeds(group);
  const { remainingNeeds, coverage } = applyStock(needs, stock, catalog.ingredients, today);
  return {
    recipeIds: group.map((r) => r.id).sort(),
    basket: planBasket(remainingNeeds, catalog),
    remainingNeeds,
    coverage,
  };
}

/** Alle groepen van `size` recepten met hoogstens `maxCuisines` keukens; groepen met meer keukens worden niet eens gebouwd. */
function combinations(items: Recipe[], size: number, maxCuisines: number): Recipe[][] {
  const found: Recipe[][] = [];
  const pick = (start: number, chosen: Recipe[], cuisines: Set<string>) => {
    if (chosen.length === size) {
      found.push([...chosen]);
      return;
    }
    for (let i = start; i <= items.length - (size - chosen.length); i++) {
      const item = items[i];
      const added = !cuisines.has(item.keuken);
      if (added && cuisines.size >= maxCuisines) continue;
      if (added) cuisines.add(item.keuken);
      chosen.push(item);
      pick(i + 1, chosen, cuisines);
      chosen.pop();
      if (added) cuisines.delete(item.keuken);
    }
  };
  pick(0, [], new Set());
  return found;
}

/** De keukens van een groep recepten, de keuken met de meeste recepten eerst en bij gelijk aantal alfabetisch. */
function cuisinesOf(group: Recipe[]): string[] {
  const counts = new Map<string, number>();
  for (const r of group) counts.set(r.keuken, (counts.get(r.keuken) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
}

/** De rangschikking van een menu: mandjescore plus de variatiestraf, op hele centen afgerond. */
export function rankOf(score: number, repeatedRecipes: number): number {
  return Math.round((score + repeatedRecipes * VARIETY_PENALTY_EUR) * 100) / 100;
}

/** De naam van de keuken(s) van een groep recepten, bijvoorbeeld "grieks" of "grieks en mexicaans". */
export function cuisineLabel(group: Recipe[]): string {
  return cuisinesOf(group).join(" en ");
}

interface Candidate {
  group: Recipe[];
  combo: Combo;
  cuisines: string[];
  /** Mandjescore plus de variatiestraf: waarop wordt gesorteerd. */
  rank: number;
}

export function selectWeek(input: SelectInput): WeekMenu | null {
  const { catalog, history, stock, today } = input;
  const historyDate = input.historyDate ?? today;
  const margin = input.margin ?? DEFAULT_MARGIN;
  const size = input.recipesPerMenu ?? DEFAULT_RECIPES_PER_MENU;
  if (!Number.isInteger(size) || size < MIN_RECIPES_PER_MENU || size > MAX_RECIPES_PER_MENU) {
    throw new Error(`kies ${MIN_RECIPES_PER_MENU} tot ${MAX_RECIPES_PER_MENU} recepten`);
  }
  const chosenCuisines = input.cuisines ?? [];
  if (chosenCuisines.length > 2) throw new Error("kies hoogstens 2 keukens");
  if (new Set(chosenCuisines).size !== chosenCuisines.length) throw new Error("kies twee verschillende keukens");
  const maxCuisines = chosenCuisines.length > 0 ? chosenCuisines.length : (input.maxCuisines ?? DEFAULT_MAX_CUISINES);
  // Met een keuze van de klant doen alleen recepten uit die keuken(s) mee. De variatiestraf kijkt naar de keukens van
  // het vorige menu, ook als die buiten deze keuze vallen: `previousCuisines` gebruikt daarom alle recepten.
  const allRecipes = input.recipes;
  const recipes = chosenCuisines.length > 0 ? allRecipes.filter((r) => chosenCuisines.includes(r.keuken)) : allRecipes;

  // Recepten van de afgelopen 4 weken, met de datum waarop ze het laatst zijn voorgesteld.
  const lastProposed = new Map<string, string>();
  for (const entry of history) {
    const age = daysBetween(entry.weekOf, historyDate);
    if (age < 0 || age > RECENT_DAYS) continue;
    for (const id of entry.recipeIds) {
      const seen = lastProposed.get(id);
      if (!seen || entry.weekOf > seen) lastProposed.set(id, entry.weekOf);
    }
  }
  const excluded = recipes
    .filter((r) => lastProposed.has(r.id))
    .sort((a, b) => lastProposed.get(a.id)!.localeCompare(lastProposed.get(b.id)!) || a.id.localeCompare(b.id));
  const available = recipes.filter((r) => !lastProposed.has(r.id));

  // Keukens van het vorige menu, als dat recent was: recepten daaruit krijgen een kleine straf.
  const previous = history
    .filter((h) => {
      const age = daysBetween(h.weekOf, historyDate);
      return age >= 0 && age <= VARIETY_DAYS;
    })
    .sort((a, b) => b.weekOf.localeCompare(a.weekOf))[0];
  const previousCuisines = new Set(
    previous ? allRecipes.filter((r) => previous.recipeIds.includes(r.id)).map((r) => r.keuken) : [],
  );

  const evaluate = (group: Recipe[]): Candidate | null => {
    try {
      const combo = evaluateCombo(group, catalog, stock, today);
      const repeated = group.filter((r) => previousCuisines.has(r.keuken)).length;
      return { group, combo, cuisines: cuisinesOf(group), rank: rankOf(combo.basket.score, repeated) };
    } catch (error) {
      if (error instanceof NoProductsError) return null; // een product ontbreekt: deze combinatie valt af
      throw error;
    }
  };
  const byRank = (a: Candidate, b: Candidate) =>
    a.rank - b.rank ||
    a.cuisines.length - b.cuisines.length ||
    a.combo.recipeIds.join(",").localeCompare(b.combo.recipeIds.join(","));
  // Bij twee gekozen keukens moeten beide in het menu zitten.
  const complete = (c: Candidate) => !(chosenCuisines.length === 2 && c.cuisines.length < 2);

  /** Alle combinaties met hoogstens `maxCuisines` keukens en een compleet mandje. Dit is exact. */
  const exhaustive = (pool: Recipe[]): Candidate[] =>
    combinations(pool, size, maxCuisines)
      .map(evaluate)
      .filter((c): c is Candidate => c !== null && complete(c));

  /**
   * Voor grote menu's uit een grote pool zijn er te veel combinaties: begin met alle groepen van 3 en breid per stap
   * alleen de beste `BEAM_WIDTH` uit met één recept. Dat vindt vrijwel altijd het goedkoopste menu, maar het is niet bewezen.
   */
  const beamSearch = (pool: Recipe[]): Candidate[] => {
    let level = combinations(pool, 3, maxCuisines).map(evaluate).filter((c): c is Candidate => c !== null);
    for (let n = 4; n <= size; n++) {
      level.sort(byRank);
      const seen = new Set<string>();
      const next: Candidate[] = [];
      for (const base of level.slice(0, BEAM_WIDTH)) {
        for (const recipe of pool) {
          if (base.group.includes(recipe)) continue;
          const group = [...base.group, recipe];
          if (new Set(group.map((r) => r.keuken)).size > maxCuisines) continue;
          const key = group.map((r) => r.id).sort().join(",");
          if (seen.has(key)) continue;
          seen.add(key);
          const candidate = evaluate(group);
          if (candidate) next.push(candidate);
        }
      }
      level = next;
    }
    return level.filter(complete);
  };

  const candidates = (pool: Recipe[]): Candidate[] =>
    // Bij twee gekozen keukens moeten er beide in zitten; dat kan de gerichte zoekmethode missen, dus altijd exact.
    size <= EXACT_MAX_SIZE || pool.length <= EXACT_MAX_POOL || chosenCuisines.length === 2
      ? exhaustive(pool)
      : beamSearch(pool);

  const reinstate = [...excluded];
  for (;;) {
    const all = candidates(available);
    if (all.length > 0) {
      all.sort(byRank);
      const [best, ...others] = all;
      const threshold = Math.max(best.rank * (1 + margin), best.rank + MIN_MARGIN_EUR);
      const within = others.filter((c) => c.rank <= threshold + 1e-9);

      // Alternatieven moeten echt anders zijn: eerst die met hoogstens 1 gedeeld recept, daarna aanvullen.
      const chosen: Candidate[] = [best];
      // Bij 3 recepten hoogstens 1 gedeeld recept; bij grotere menu's ruimer, anders bestaan er geen echte alternatieven.
      const maxShared = Math.max(1, size - 2);
      const shared = (a: Candidate, b: Candidate) => a.combo.recipeIds.filter((id) => b.combo.recipeIds.includes(id)).length;
      for (const c of within) {
        if (chosen.length > MAX_ALTERNATIVES) break;
        if (chosen.every((other) => shared(c, other) <= maxShared)) chosen.push(c);
      }
      for (const c of within) {
        if (chosen.length > MAX_ALTERNATIVES) break;
        if (!chosen.includes(c)) chosen.push(c);
      }
      const alternatives = chosen
        .slice(1)
        .sort((a, b) => a.rank - b.rank || a.combo.recipeIds.join(",").localeCompare(b.combo.recipeIds.join(",")));
      return {
        keuken: best.cuisines.join(" en "),
        best: best.combo,
        alternatives: alternatives.map((c) => c.combo),
      };
    }
    if (reinstate.length === 0) return null;
    available.push(reinstate.shift()!);
  }
}

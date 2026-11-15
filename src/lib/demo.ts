import { DEFAULT_RECIPES_PER_MENU, MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "./algorithm/select";
import { daysBetween } from "./algorithm/dates";
import type { Ingredient, Recipe } from "./algorithm/types";
import { loadContext, todayInAmsterdam } from "./context";
import { loadCatalog, snapshotInfo } from "./data";
import { optionsPriceDate } from "./snapshot";
import { avoidKey } from "./avoid";
import { allowsRecipe, type Diet } from "./diet";
import { DEFAULT_PERSONS, scaleRecipe } from "./persons";
import type { MenuContext, MenuOption, ShoppingLine } from "./weekly/types";
import { buildWeeklyMenu } from "./weekly/menu";

/** Hoeveel keukens een bezoeker in de demo kan combineren (zelfde grens als in het algoritme). */
export const MAX_DEMO_CUISINES = 2;

/**
 * Leest de gekozen keukens uit de querystring: alleen bekende, zonder dubbelen, hoogstens twee.
 * Alles wat we niet kennen laten we vallen; de waarde komt van een bezoeker.
 */
export function parseDemoCuisines(raw: string | string[] | undefined, kitchens: string[]): string[] {
  return knownUnique(raw, kitchens).slice(0, MAX_DEMO_CUISINES);
}

/** Of de bezoeker meer keukens koos dan de demo toestaat; dan gebruiken we alleen de eerste twee. */
export function exceedsDemoCuisines(raw: string | string[] | undefined, kitchens: string[]): boolean {
  return knownUnique(raw, kitchens).length > MAX_DEMO_CUISINES;
}

function knownUnique(raw: string | string[] | undefined, kitchens: string[]): string[] {
  const values = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  const known = new Set(kitchens);
  const chosen: string[] = [];
  for (const value of values) {
    if (known.has(value) && !chosen.includes(value)) chosen.push(value);
  }
  return chosen;
}

/** Het aantal recepten uit de querystring: een geheel getal van 2 tot 6, anders het standaardaantal. */
export function parseDemoCount(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || !/^\d$/.test(value)) return DEFAULT_RECIPES_PER_MENU;
  const count = Number(value);
  return count >= MIN_RECIPES_PER_MENU && count <= MAX_RECIPES_PER_MENU ? count : DEFAULT_RECIPES_PER_MENU;
}

/** Hoe oud de prijzen van de demo zijn ten opzichte van vandaag, in hele dagen. */
export function priceAgeDays(today: string, snapshotDate: string): number {
  return Math.max(0, daysBetween(snapshotDate, today));
}

/**
 * De vergelijking met HelloFresh gebruikt de datum van de prijssnapshot in plaats van vandaag, zodat de pagina
 * bruikbaar blijft tussen twee prijsverversingen (de pagina zet de leeftijd van de prijzen er duidelijk bij).
 * Bonussen volgen wel de echte dag: een actie die gisteren afliep of morgen begint telt niet mee.
 * `today` (en dus de leeftijd van de HelloFresh-referentie) volgt de oudste prijsdatum van de catalogus, zodat de
 * vergelijking bij een gedeeltelijke verversing niet strenger wordt dan de prijzen zelf; het mandje toont zijn eigen
 * datum (`priceDate`), de 7-dagenwaarschuwing rekent tegen de echte dag.
 */
export function demoContext(today: string = todayInAmsterdam(), persons: number = DEFAULT_PERSONS): MenuContext & { snapshotDate: string } {
  const base = loadContext(snapshotInfo().datum);
  return {
    ...base,
    catalog: loadCatalog(today),
    recipes: persons === DEFAULT_PERSONS ? base.recipes : base.recipes.map((r) => scaleRecipe(r, persons)),
    persons,
  };
}

/** De prijsdatum van wat een demopagina toont: de oudste van de getoonde mandjes; zonder mandje die van de hele catalogus. */
export function demoPriceDate(options: { priceDate?: string }[], ctx: { snapshotDate: string }): string {
  return optionsPriceDate(options, ctx.snapshotDate);
}

const nl = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 2 });

/** "Kidneybonen (blik)" als "kidneybonen": kleine letters, en een eenheid die al in de naam staat valt weg. */
export function plainName(ingredient: Ingredient): string {
  const suffix = ` (${ingredient.eenheid})`;
  const name = ingredient.naam.endsWith(suffix) ? ingredient.naam.slice(0, -suffix.length) : ingredient.naam;
  return name.charAt(0).toLowerCase() + name.slice(1);
}

export interface ReuseHighlight {
  ingredientId: string;
  naam: string;
  /** In hoeveel recepten van dit menu het ingrediënt voorkomt. */
  recipes: number;
  /** Hoeveel verpakkingen daarvoor gekocht worden. */
  packs: number;
  product: string;
}

/**
 * Ingrediënten die je met minder verpakkingen koopt dan er recepten zijn die het gebruiken: daar zit de winst.
 * Drie recepten met elk een eigen blik tomaten zijn geen hergebruik.
 */
export function reuseHighlights(
  recipeIds: string[],
  shoppingList: ShoppingLine[],
  recipes: Recipe[],
  ingredients: Record<string, Ingredient>,
): ReuseHighlight[] {
  const inMenu = recipes.filter((r) => recipeIds.includes(r.id));
  const result: ReuseHighlight[] = [];
  for (const id of new Set(shoppingList.map((l) => l.ingredientId))) {
    const count = inMenu.filter((r) => r.ingredienten.some((line) => line.id === id)).length;
    if (count < 2) continue;
    const lines = shoppingList.filter((l) => l.ingredientId === id);
    const packs = lines.reduce((sum, l) => sum + l.count, 0);
    if (packs >= count) continue;
    result.push({
      ingredientId: id,
      naam: ingredients[id] ? plainName(ingredients[id]) : id,
      recipes: count,
      packs,
      product: [...new Set(lines.map((l) => l.name))].join(" + "),
    });
  }
  return result;
}

/** Een hoeveelheid als tekst, bijvoorbeeld "250 g spaghetti" of "2 ui" (de eenheid "stuk" laten we weg). */
export function quantityText(amount: number, ingredient: Ingredient): string {
  const unit = ingredient.eenheid === "stuk" ? "" : `${ingredient.eenheid} `;
  return `${nl.format(amount)} ${unit}${plainName(ingredient)}`;
}

/** De ingrediëntenregels van een recept, bijvoorbeeld "250 g spaghetti" of "2 teen knoflook". */
export function recipeLines(recipe: Recipe, ingredients: Record<string, Ingredient>): string[] {
  return recipe.ingredienten.map((line) => {
    const ingredient = ingredients[line.id];
    return ingredient ? quantityText(line.hoeveelheid, ingredient) : `${nl.format(line.hoeveelheid)} ${line.id}`;
  });
}

export interface DemoMenu {
  keuken: string;
  options: MenuOption[];
}

const cache = new Map<string, DemoMenu | null>();
let cacheDay = "";

/**
 * Het demomenu voor de gekozen keukens, zonder klantgegevens: lege voorraad en geen geschiedenis.
 * Het resultaat wordt per dag onthouden: het aantal combinaties is klein, en zo kan een bezoeker de server niet
 * steeds opnieuw laten rekenen.
 */
export function getDemoMenu(
  cuisines: string[],
  today: string = todayInAmsterdam(),
  recipesPerMenu: number = DEFAULT_RECIPES_PER_MENU,
  persons: number = DEFAULT_PERSONS,
  diet: Diet = "alles",
  avoid: string[] = [],
): DemoMenu | null {
  // Bonussen wisselen per dag: een onthouden menu van gisteren kan een verlopen actieprijs bevatten.
  if (today !== cacheDay) {
    cache.clear();
    cacheDay = today;
  }
  const key = `${diet}:${avoidKey(avoid)}:${persons}:${recipesPerMenu}:${[...cuisines].sort().join("+")}`;
  if (cache.has(key)) return cache.get(key)!;

  const ctx = demoContext(today, persons);
  ctx.recipes = ctx.recipes.filter(r => allowsRecipe(r, ctx.catalog.ingredients, diet, avoid));
  const menu = buildWeeklyMenu(ctx, {
    history: [],
    stock: [],
    cuisinePreference: { cuisines: [...cuisines].sort() },
  }, { recipesPerMenu });
  cache.set(key, menu);
  return menu;
}

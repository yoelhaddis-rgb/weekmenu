import { buildReview } from "../algorithm/review";
import { evaluateCombo, selectWeek, type Combo } from "../algorithm/select";
import type { StockEntry } from "../algorithm/pantry";
import { basketToItems, buildAddMultipleUrl } from "../ah";
import { computeSavings } from "../savings";
import { assertSnapshotFresh, basketPriceDate } from "../snapshot";
import type {
  CustomerState,
  MenuContext,
  MenuOption,
  Problem,
  ShoppingLine,
} from "./types";
import { recipeCountOf } from "./recipeCount";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Elk recept is voor 2 personen. */
const PERSONS = 2;

/** Daarboven kapt WhatsApp of een browser een link mogelijk af. */
const MAX_URL_LENGTH = 1800;

function shoppingList(combo: Combo, ctx: MenuContext): ShoppingLine[] {
  return combo.basket.lines.flatMap((line) =>
    line.plan.packs.map((pack) => {
      const product = ctx.catalog.products[line.ingredientId]?.find((p) => p.id === pack.productId);
      return {
        ingredientId: line.ingredientId,
        productId: pack.productId,
        name: product?.name ?? pack.productId,
        count: pack.count,
        unitPrice: pack.unitPrice,
        lineCost: round2(pack.count * pack.unitPrice),
      };
    }),
  );
}

/** Een recept uit het opgeslagen menu staat niet meer in de receptenpool. */
export class UnknownRecipeError extends Error {
  constructor(readonly recipeId: string) {
    super(`onbekend recept "${recipeId}"`);
    this.name = "UnknownRecipeError";
  }
}

const sumCost = (lines: { plan: { cost: number } }[]) =>
  lines.reduce((sum, l) => sum + Math.round(l.plan.cost * 100), 0) / 100;

/**
 * Haalt vervangende producten uit het mandje die de klant afwees; die koopt hij zelf.
 * De kosten van die producten tellen nog wel mee voor de besparingsvergelijking, zodat de claim niet wordt opgeblazen.
 */
function dropRejected(
  combo: Combo,
  rejected: string[],
): { combo: Combo; selfArranged: string[]; droppedCost: number } {
  const dropped = combo.basket.lines.filter((l) => l.substituted && rejected.includes(l.ingredientId));
  if (dropped.length === 0) return { combo, selfArranged: [], droppedCost: 0 };

  const lines = combo.basket.lines.filter((l) => !dropped.includes(l));
  const cost = sumCost(lines);
  return {
    combo: { ...combo, basket: { lines, cost, verseWasteValue: 0, score: cost } },
    selfArranged: dropped.map((l) => l.ingredientId),
    droppedCost: sumCost(dropped),
  };
}

function urlBasket(url: string): Map<string, number> | null {
  try {
    const counts = new Map<string, number>();
    for (const part of new URL(url).searchParams.getAll("p")) {
      const [id, count] = part.split(":");
      counts.set(id, (counts.get(id) ?? 0) + Number(count));
    }
    return counts;
  } catch {
    return null;
  }
}

/** Controleert dat de link precies het mandje bevat: dezelfde producten met dezelfde aantallen. */
function linkMatchesItems(url: string, items: { productId: string; count: number }[]): boolean {
  const fromUrl = urlBasket(url);
  if (!fromUrl) return false;
  const fromItems = new Map<string, number>();
  for (const { productId, count } of items) fromItems.set(productId, (fromItems.get(productId) ?? 0) + count);
  return fromUrl.size === fromItems.size && [...fromItems].every(([id, count]) => fromUrl.get(id) === count);
}

/** Zet een berekende combinatie om in alles wat de klant te zien krijgt: mandje, link, lijst, review en besparing. */
export function toMenuOption(
  combo: Combo,
  ctx: MenuContext,
  selfArranged: string[] = [],
  extraCost = 0,
): MenuOption {
  const items = basketToItems(combo.basket);
  const persons = ctx.persons ?? PERSONS;
  return {
    basket: combo.basket,
    coverage: combo.coverage,
    selfArranged,
    recipeIds: combo.recipeIds,
    cost: combo.basket.cost,
    perPortion: round2(combo.basket.cost / (combo.recipeIds.length * persons)),
    items,
    shoppingList: shoppingList(combo, ctx),
    review: buildReview(combo),
    priceDate: basketPriceDate(combo.basket, ctx.catalog, ctx.snapshotDate ?? ctx.today),
    // De HelloFresh-prijs geldt voor een box met precies zoveel porties; bij een ander aantal recepten vergelijken we niet.
    savings:
      combo.recipeIds.length * persons === ctx.reference.portiesPerBox
        ? computeSavings({
            referencePerPortion: ctx.reference.prijsPerPortie,
            referenceDate: ctx.reference.datum,
            basketCost: round2(combo.basket.cost + extraCost),
            portions: ctx.reference.portiesPerBox,
            today: ctx.today,
          })
        : null,
    url: items.length > 0 ? buildAddMultipleUrl(items) : null,
  };
}

/** Het menu van deze week: de beste optie eerst, met maximaal 2 alternatieven. Null als er geen menu mogelijk is. */
export function buildWeeklyMenu(
  ctx: MenuContext,
  state: CustomerState,
  options: { historyDate?: string; recipesPerMenu?: number } = {},
): { keuken: string; options: MenuOption[] } | null {
  const preference = state.cuisinePreference;
  const menu = selectWeek({
    recipes: ctx.recipes,
    catalog: ctx.catalog,
    history: state.history,
    stock: state.stock,
    today: ctx.today,
    historyDate: options.historyDate,
    recipesPerMenu: options.recipesPerMenu ?? recipeCountOf(state),
    cuisines: preference?.cuisines,
    ...(preference?.single && preference.cuisines.length === 0 && { maxCuisines: 1 }),
  });
  if (!menu) return null;
  return {
    keuken: menu.keuken,
    options: [menu.best, ...menu.alternatives].map((combo) => toMenuOption(combo, ctx)),
  };
}

/** Berekent een optie opnieuw nadat de klant heeft aangegeven welke voorraad hij niet in huis heeft. */
export function recomputeOption(
  ctx: MenuContext,
  stock: StockEntry[],
  recipeIds: string[],
  notInStock: string[],
  rejected: string[] = [],
): MenuOption {
  const group = recipeIds.map((id) => {
    const recipe = ctx.recipes.find((r) => r.id === id);
    if (!recipe) throw new UnknownRecipeError(id);
    return recipe;
  });
  const adjusted = stock.filter((entry) => !notInStock.includes(entry.ingredientId));
  const { combo, selfArranged, droppedCost } = dropRejected(
    evaluateCombo(group, ctx.catalog, adjusted, ctx.today),
    rejected,
  );
  return toMenuOption(combo, ctx, selfArranged, droppedCost);
}

/** Controles vóór verzending: fouten blokkeren, waarschuwingen mag je bewust negeren. */
export function preflight(
  options: MenuOption[],
  ctx: MenuContext & { snapshotDate: string },
): Problem[] {
  const problems: Problem[] = [];

  const knownProductIds = new Set(
    Object.values(ctx.catalog.products).flatMap((list) => list.map((p) => p.id)),
  );

  options.forEach((option, index) => {
    // De 7-dagenregel geldt per mandje, op de oudste prijsdatum van de producten die erin zitten.
    try {
      assertSnapshotFresh(option.priceDate ?? ctx.snapshotDate, ctx.today);
    } catch (error) {
      problems.push({ severity: "fout", bericht: `optie ${index + 1}: ${(error as Error).message}` });
    }
    for (const { productId } of option.items) {
      if (!knownProductIds.has(productId)) {
        problems.push({
          severity: "fout",
          bericht: `optie ${index + 1}: product ${productId} staat niet in de prijscatalogus`,
        });
      }
    }
    if (option.url !== null && !linkMatchesItems(option.url, option.items)) {
      problems.push({ severity: "fout", bericht: `optie ${index + 1}: de link komt niet overeen met het mandje` });
    }
    if (option.url !== null && option.url.length > MAX_URL_LENGTH) {
      problems.push({
        severity: "waarschuwing",
        bericht: `optie ${index + 1}: de link is erg lang (${option.url.length} tekens) en past mogelijk niet in een bericht`,
      });
    }
    if (option.url === null) {
      problems.push({
        severity: "waarschuwing",
        bericht: `optie ${index + 1}: alles is al in huis, er is geen mandje om te vullen`,
      });
    }
  });

  if (options.some((option) => option.savings === null)) {
    problems.push({
      severity: "waarschuwing",
      bericht: "de besparing is niet te tonen: de HelloFresh-referentieprijs is verouderd",
    });
  }

  return problems;
}

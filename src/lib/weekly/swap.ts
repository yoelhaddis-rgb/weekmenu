import { NoProductsError } from "../algorithm/basket";
import { isPriceDateFresh, optionsPriceDate } from "../snapshot";
import type { Store } from "../store/types";
import { track } from "./events";
import { recomputeOption, UnknownRecipeError } from "./menu";
import { mutate, reprice, resolveState, type ActionResult, type ServiceContext } from "./service";

export interface SwapSuggestion {
  recipeId: string;
  /** Mandjekosten van het menu na de wissel. */
  cost: number;
  /** Verschil met het huidige menu: positief is duurder. */
  extraCost: number;
  /** Extra waarde aan verse producten die na de wissel overblijft, ten opzichte van het huidige menu (nooit negatief). */
  wasteValue: number;
}

export type SwapSuggestionsResult =
  | { ok: true; currentCost: number; suggestions: SwapSuggestion[] }
  | { ok: false; reason: string };

const round2 = (n: number) => Math.round(n * 100) / 100;

const replaced = (recipeIds: string[], replaceId: string, withId: string) =>
  recipeIds.map((id) => (id === replaceId ? withId : id));

/** Alle recepten waarmee de klant een recept uit het gekozen menu kan vervangen, met de prijs van die wissel. */
export async function getSwapSuggestions(
  store: Store,
  token: string,
  replaceId: string,
  ctx: ServiceContext,
): Promise<SwapSuggestionsResult> {
  const state = await resolveState(store, token, ctx.today);
  if (state.status !== "ok") return { ok: false, reason: state.status };
  const { menu, customer } = state;
  const stored = menu.options[menu.chosen];
  if (!stored.recipeIds.includes(replaceId)) return { ok: false, reason: "recept zit niet in het menu" };
  // De basislijn met dezelfde (huidige) prijzen als de voorstellen, anders klopt de meerprijs niet na een nieuwe snapshot.
  let current;
  try {
    current = recomputeOption(ctx, customer.stock, stored.recipeIds, menu.notInStock, menu.rejected);
  } catch (error) {
    if (error instanceof NoProductsError) return { ok: false, reason: "producten niet meer beschikbaar" };
    if (error instanceof UnknownRecipeError) return { ok: false, reason: "recept niet meer beschikbaar" };
    throw error;
  }

  if (!isPriceDateFresh(current.priceDate ?? ctx.snapshotDate, ctx.today)) return { ok: false, reason: "prijzen verouderd" };

  const suggestions: SwapSuggestion[] = [];
  for (const recipe of ctx.recipes) {
    if (current.recipeIds.includes(recipe.id)) continue;
    try {
      const option = recomputeOption(
        ctx,
        customer.stock,
        replaced(current.recipeIds, replaceId, recipe.id),
        menu.notInStock,
        menu.rejected,
      );
      // Een wissel met een product ouder dan 7 dagen kan niet worden doorgevoerd, dus bieden we hem niet aan.
      if (!isPriceDateFresh(option.priceDate ?? ctx.snapshotDate, ctx.today)) continue;
      suggestions.push({
        recipeId: recipe.id,
        cost: option.cost,
        extraCost: round2(option.cost - current.cost),
        wasteValue: round2(Math.max(0, option.basket.verseWasteValue - current.basket.verseWasteValue)),
      });
    } catch (error) {
      if (!(error instanceof NoProductsError)) throw error;
    }
  }
  suggestions.sort((a, b) => a.extraCost - b.extraCost || a.recipeId.localeCompare(b.recipeId));
  return { ok: true, currentCost: current.cost, suggestions };
}

/** Vervangt één recept in het gekozen menu door een ander recept en rekent het mandje opnieuw door. */
export async function swapRecipe(
  store: Store,
  token: string,
  input: { replaceId: string; withId: string },
  ctx: ServiceContext,
): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };
    const current = menu.options[menu.chosen];
    if (!current.recipeIds.includes(input.replaceId)) return { ok: false, reason: "recept zit niet in het menu" };
    if (current.recipeIds.includes(input.withId)) return { ok: false, reason: "recept zit al in het menu" };
    if (!ctx.recipes.some((r) => r.id === input.withId)) return { ok: false, reason: "recept niet meer beschikbaar" };

    const draft = { ...menu };
    const repriced = reprice(draft, customer, ctx);
    if (!repriced.ok) return repriced;

    const recipeIds = replaced(current.recipeIds, input.replaceId, input.withId);
    try {
      const option = recomputeOption(ctx, customer.stock, recipeIds, draft.notInStock, draft.rejected);
      if (!isPriceDateFresh(option.priceDate ?? ctx.snapshotDate, ctx.today)) return { ok: false, reason: "prijzen verouderd" };
      // Een andere optie met precies dezelfde recepten vervalt: twee gelijke kaarten zijn verwarrend.
      const key = (ids: string[]) => [...ids].sort().join(",");
      const options = draft.options.map((o, i) => (i === draft.chosen ? option : o));
      draft.options = options.filter((o, i) => i === draft.chosen || key(o.recipeIds) !== key(option.recipeIds));
      draft.chosen = draft.options.indexOf(option);
      draft.snapshotDate = optionsPriceDate(draft.options, ctx.snapshotDate);
    } catch (error) {
      if (error instanceof NoProductsError) return { ok: false, reason: "producten niet meer beschikbaar" };
      if (error instanceof UnknownRecipeError) return { ok: false, reason: "recept niet meer beschikbaar" };
      throw error;
    }

    const entry = customer.history.find((h) => h.weekOf === draft.weekOf);
    if (entry) entry.recipeIds = recipeIds;
    await store.saveMenu(draft);
    await store.saveCustomer(customer);
    await track(store, customer.id, draft.id, "recept_gewisseld");
    return { ok: true, menu: draft, repriced: repriced.repriced };
  });
}

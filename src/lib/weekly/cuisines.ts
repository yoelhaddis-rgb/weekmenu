import { NoProductsError } from "../algorithm/basket";
import { assertSnapshotFresh } from "../snapshot";
import type { Store } from "../store/types";
import { track } from "./events";
import { buildWeeklyMenu, preflight, recomputeOption, UnknownRecipeError } from "./menu";
import { mutate, type ActionResult, type ServiceContext } from "./service";
import type { CuisinePreference } from "./types";

const sameChoice = (a: CuisinePreference | undefined, b: CuisinePreference | undefined) =>
  JSON.stringify([[...(a?.cuisines ?? [])].sort(), Boolean(a?.single)]) ===
  JSON.stringify([[...(b?.cuisines ?? [])].sort(), Boolean(b?.single)]);

/** Valt bij 'verras me' weg; bij één keuken zonder naam blijft alleen `single` over. */
function normalise(preference: CuisinePreference): CuisinePreference | undefined {
  if (preference.cuisines.length > 0) return { cuisines: [...preference.cuisines] };
  return preference.single ? { cuisines: [], single: true } : undefined;
}

/**
 * De klant kiest zijn keuken(s): het menu van deze week wordt ter plekke opnieuw samengesteld (zelfde token en menu-id,
 * met zijn voorraadcorrecties) en de keuze blijft gelden voor de volgende weken.
 */
export async function setCuisinePreference(
  store: Store,
  token: string,
  preference: CuisinePreference,
  ctx: ServiceContext,
): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };

    const known = new Set(ctx.recipes.map((r) => r.keuken));
    if (preference.cuisines.some((c) => !known.has(c))) return { ok: false, reason: "onbekende keuken" };
    if (preference.cuisines.length > 2) return { ok: false, reason: "kies hoogstens 2 keukens" };
    if (new Set(preference.cuisines).size !== preference.cuisines.length) {
      return { ok: false, reason: "kies twee verschillende keukens" };
    }
    try {
      assertSnapshotFresh(ctx.snapshotDate, ctx.today);
    } catch {
      return { ok: false, reason: "prijzen verouderd" };
    }

    const chosen = normalise(preference);
    // Dezelfde keuze nog eens opslaan verandert niets: een eerder gekozen optie of wissel blijft staan.
    if (sameChoice(chosen, customer.cuisinePreference)) return { ok: true, menu, repriced: false };

    const history = customer.history.filter((h) => h.weekOf !== menu.weekOf);
    // Voorraad die de klant niet in huis heeft telt niet mee, en de geschiedenis wordt gemeten vanaf de datum van dit menu.
    const stock = customer.stock.filter((e) => !menu.notInStock.includes(e.ingredientId));
    const built = buildWeeklyMenu(
      ctx,
      { history, stock, cuisinePreference: chosen, aantalRecepten: customer.aantalRecepten },
      { historyDate: menu.weekOf },
    );
    if (!built) return { ok: false, reason: "geen menu mogelijk met die keuze" };

    let options;
    try {
      options = built.options.map((o) =>
        recomputeOption(ctx, customer.stock, o.recipeIds, menu.notInStock, menu.rejected),
      );
    } catch (error) {
      if (error instanceof NoProductsError) return { ok: false, reason: "producten niet meer beschikbaar" };
      if (error instanceof UnknownRecipeError) return { ok: false, reason: "recept niet meer beschikbaar" };
      throw error;
    }
    if (preflight(options, ctx).some((p) => p.severity === "fout")) {
      return { ok: false, reason: "producten niet meer beschikbaar" };
    }

    const repriced = menu.snapshotDate !== ctx.snapshotDate;
    const draft = { ...menu, options, chosen: 0, keuken: built.keuken, snapshotDate: ctx.snapshotDate };
    customer.history = [...history, { weekOf: menu.weekOf, keuken: built.keuken, recipeIds: options[0].recipeIds }];
    if (chosen) customer.cuisinePreference = chosen;
    else delete customer.cuisinePreference;

    await store.saveMenu(draft);
    await store.saveCustomer(customer);
    await track(store, customer.id, draft.id, "keuken_gekozen");
    return { ok: true, menu: draft, repriced };
  });
}

import { randomUUID } from "node:crypto";
import { NoProductsError } from "../algorithm/basket";
import { addDays, daysBetween } from "../algorithm/dates";
import { settleStock } from "../algorithm/pantry";
import { isPriceDateFresh, optionsPriceDate } from "../snapshot";
import type { Store } from "../store/types";
import { stockFromChecklist } from "./coldstart";
import { KeyedMutex } from "./lock";
import { track } from "./events";
import { buildWeeklyMenu, preflight, recomputeOption, UnknownRecipeError } from "./menu";
import { createToken, hashToken, isValidTokenFormat } from "./tokens";
import type {
  Customer,
  MenuContext,
  MenuOption,
  MenuView,
  Problem,
  PublicMenuOption,
  WeeklyMenu,
} from "./types";
import { parseRecipeCount } from "./recipeCount";

/** Een menu en zijn tokenlink gelden 7 dagen: de vrijdag zelf plus 6 dagen. */
const MENU_VALID_DAYS = 6;
/** Een klant kan niet meer ingrediënten aanvinken dan er in de catalogus bestaan; dit begrenst de invoer. */
const MAX_INGREDIENT_IDS = 200;
/** Zoveel afgeboekte menu's onthouden we per klant; genoeg om een herhaalde bevestiging te herkennen. */
const MAX_SETTLED_MENUS = 50;
const PHONE_E164 = /^\+[1-9]\d{7,14}$/;

export type ServiceContext = MenuContext & { snapshotDate: string };

export type GenerateResult =
  | { ok: true; menu: WeeklyMenu; token: string; problems: Problem[] }
  | { ok: false; reason: string };

/** Alleen het menu, nooit de klant: persoonsgegevens horen niet bij een pagina te komen. */
export type Resolved =
  | { status: "ok"; menu: WeeklyMenu }
  | { status: "ongeldig" }
  | { status: "verlopen" }
  | { status: "vervangen" };

export type ViewResult =
  | { status: "ok"; view: MenuView }
  | { status: "ongeldig" }
  | { status: "verlopen" }
  | { status: "vervangen" };

/** `repriced` is true als de prijssnapshot sinds het genereren is vernieuwd en het menu opnieuw is geprijsd. */
export type ActionResult = { ok: true; menu: WeeklyMenu; repriced: boolean } | { ok: false; reason: string };

export type State =
  | { status: "ok"; menu: WeeklyMenu; customer: Customer }
  | { status: "ongeldig" | "verlopen" | "vervangen" };

/** Eén slot per klant, gedeeld binnen het proces (ook als Next.js de module per route dupliceert). */
const locks: KeyedMutex = ((globalThis as { __weekmenuLocks?: KeyedMutex }).__weekmenuLocks ??= new KeyedMutex());

const now = () => new Date().toISOString();

export async function createCustomer(
  store: Store,
  input: { naam: string; telefoon?: string; whatsappOptIn: boolean; aantalRecepten?: number },
): Promise<Customer> {
  const naam = input.naam.trim();
  if (!naam) throw new Error("naam is verplicht");
  if (input.telefoon !== undefined && !PHONE_E164.test(input.telefoon)) {
    throw new Error("telefoonnummer moet internationaal zijn, bijvoorbeeld +31612345678");
  }
  if (input.whatsappOptIn && input.telefoon === undefined) {
    throw new Error("toestemming voor WhatsApp vraagt om een telefoonnummer");
  }
  if (input.aantalRecepten !== undefined) parseRecipeCount(input.aantalRecepten);

  const customer: Customer = {
    id: randomUUID(),
    naam,
    ...(input.telefoon !== undefined && { telefoon: input.telefoon }),
    whatsappOptIn: input.whatsappOptIn,
    ...(input.whatsappOptIn && { whatsappOptInAt: now() }),
    onboardingDone: false,
    ...(input.aantalRecepten !== undefined && { aantalRecepten: input.aantalRecepten }),
    stock: [],
    history: [],
    createdAt: now(),
  };
  await store.saveCustomer(customer);
  return customer;
}

/** Verwijdert een klant met al zijn menu's en gebeurtenissen. Geeft false als de klant niet bestond. */
export async function deleteCustomerData(store: Store, customerId: string): Promise<boolean> {
  return locks.run(customerId, () => store.deleteCustomer(customerId));
}

/** Zet WhatsApp-toestemming in één keer uit: geen berichten meer, ook niet bij een volgende vrijdag. */
export async function optOut(store: Store, customerId: string): Promise<void> {
  await locks.run(customerId, async () => {
    const customer = await store.getCustomer(customerId);
    if (!customer) throw new Error(`klant "${customerId}" niet gevonden`);
    const updated: Customer = { ...customer, whatsappOptIn: false };
    delete updated.whatsappOptInAt;
    await store.saveCustomer(updated);
  });
}

/** De klant past in één keer de voorraad en de vervangers aan; het menu wordt één keer herberekend. */
export async function saveReview(
  store: Store,
  token: string,
  input: { notInStock: string[]; rejected: string[] },
  ctx: ServiceContext,
): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };
    const draft: WeeklyMenu = {
      ...menu,
      notInStock: knownIngredients(ctx, input.notInStock),
      rejected: knownIngredients(ctx, input.rejected),
    };
    const result = reprice(draft, customer, ctx);
    if (!result.ok) return result;
    await store.saveMenu(draft);
    await track(store, customer.id, draft.id, "review_opgeslagen");
    return { ok: true, menu: draft, repriced: result.repriced };
  });
}

/** Waarom deze klant geen WhatsApp-bericht mag krijgen, of null als dat wel mag. */
export function whatsAppBlocker(customer: Customer): string | null {
  if (!customer.whatsappOptIn || customer.whatsappOptInAt === undefined) return "geen toestemming voor WhatsApp";
  if (customer.telefoon === undefined || !PHONE_E164.test(customer.telefoon)) return "geen geldig telefoonnummer";
  return null;
}

/** De verplichte controle vóór elk WhatsApp-bericht: toestemming vastgelegd én een geldig nummer. */
export function canSendWhatsApp(customer: Customer): boolean {
  return whatsAppBlocker(customer) === null;
}

/** Een menu geldt voor zijn hele geldigheidsperiode: vanaf de dag van aanmaak tot en met de laatste geldige dag. */
const coversDay = (menu: WeeklyMenu, day: string) => {
  const age = daysBetween(menu.weekOf, day);
  return age >= 0 && age <= MENU_VALID_DAYS;
};

/**
 * Maakt het weekmenu voor een klant en een persoonlijke tokenlink; weigert bij fouten zoals verouderde prijzen.
 * Een tweede menu binnen de geldigheid van het eerste mag alleen met `replace` (en niet als het al bevestigd is);
 * het oude menu en zijn link vervallen dan.
 */
export async function generateMenuFor(
  store: Store,
  customerId: string,
  ctx: ServiceContext,
  options: { replace?: boolean } = {},
): Promise<GenerateResult> {
  return locks.run(customerId, async () => {
    const customer = await store.getCustomer(customerId);
    if (!customer) return { ok: false, reason: `klant "${customerId}" niet gevonden` };

    const existing = (await store.listMenus(customerId)).find(
      (m) => m.supersededAt === undefined && coversDay(m, ctx.today),
    );
    if (existing && !options.replace) return { ok: false, reason: "er is al een menu voor deze week" };
    if (existing?.confirmedAt !== undefined) {
      return { ok: false, reason: "het menu van deze week is al bevestigd en kan niet worden vervangen" };
    }

    // Bij vervangen telt het menu dat we vervangen niet mee in de geschiedenis.
    const history = customer.history.filter((h) => h.weekOf !== existing?.weekOf);
    let built = buildWeeklyMenu(ctx, {
      history,
      stock: customer.stock,
      cuisinePreference: customer.cuisinePreference,
      aantalRecepten: customer.aantalRecepten,
    });
    const fallback: Problem[] = [];
    if (!built && customer.cuisinePreference) {
      // De keuze van de klant levert deze week geen menu op: liever een menu zonder voorkeur dan geen bericht.
      built = buildWeeklyMenu(ctx, { history, stock: customer.stock, aantalRecepten: customer.aantalRecepten });
      if (built) {
        fallback.push({
          severity: "waarschuwing",
          bericht: "de gekozen keuken(s) leverden deze week geen menu op; er is een menu zonder keuze gemaakt",
        });
      }
    }
    if (!built) return { ok: false, reason: "geen menu mogelijk met de huidige recepten en producten" };

    // De 7-dagenregel geldt per mandje: opties met een te oud product vallen stil weg; alleen als er geen enkele
    // verse optie overblijft, weigeren we het menu (preflight geeft dan de foutregel per optie).
    const freshOptions = built.options.filter((o) => isPriceDateFresh(o.priceDate ?? ctx.snapshotDate, ctx.today));
    if (freshOptions.length > 0) built = { ...built, options: freshOptions };

    const problems = [...preflight(built.options, ctx), ...fallback];
    const errors = problems.filter((p) => p.severity === "fout");
    if (errors.length > 0) return { ok: false, reason: errors.map((e) => e.bericht).join("; ") };

    const { token, hash } = createToken();
    const menu: WeeklyMenu = {
      id: randomUUID(),
      customerId,
      weekOf: ctx.today,
      validUntil: addDays(ctx.today, MENU_VALID_DAYS),
      tokenHash: hash,
      keuken: built.keuken,
      snapshotDate: optionsPriceDate(built.options, ctx.snapshotDate),
      options: built.options,
      chosen: 0,
      notInStock: [],
      rejected: [],
      createdAt: now(),
    };
    customer.history = [
      ...history,
      { weekOf: ctx.today, keuken: built.keuken, recipeIds: built.options[0].recipeIds },
    ];

    if (existing) await store.saveMenu({ ...existing, supersededAt: now() });
    await store.saveMenu(menu);
    await store.saveCustomer(customer);
    await track(store, customerId, menu.id, "menu_aangemaakt");
    return { ok: true, menu, token, problems };
  });
}

/** Voor andere servicebestanden (zoals swap.ts): het menu en de klant bij een token. */
export async function resolveState(store: Store, token: string, today: string): Promise<State> {
  if (!isValidTokenFormat(token)) return { status: "ongeldig" };
  const menu = await store.getMenuByTokenHash(hashToken(token));
  if (!menu) return { status: "ongeldig" };
  if (menu.supersededAt !== undefined) return { status: "vervangen" };
  if (daysBetween(menu.validUntil, today) > 0) return { status: "verlopen" };
  const customer = await store.getCustomer(menu.customerId);
  if (!customer) return { status: "ongeldig" };
  return { status: "ok", menu, customer };
}

/** Zoekt het menu bij een token uit een link; controleert formaat, bestaan, vervanging en geldigheid. */
export async function resolveMenu(store: Store, token: string, today: string): Promise<Resolved> {
  const state = await resolveState(store, token, today);
  return state.status === "ok" ? { status: "ok", menu: state.menu } : { status: state.status };
}

const publicOption = (o: MenuOption): PublicMenuOption => ({
  recipeIds: o.recipeIds,
  cost: o.cost,
  // Menu's die vóór deze wijziging zijn opgeslagen hebben nog geen prijs per portie.
  perPortion: o.perPortion ?? Math.round((o.cost / (o.recipeIds.length * 2)) * 100) / 100,
  items: o.items,
  shoppingList: o.shoppingList,
  review: o.review,
  ...(o.priceDate !== undefined && { priceDate: o.priceDate }),
  savings: o.savings,
  url: o.url,
  selfArranged: o.selfArranged,
});

/** De weergave voor een pagina: alleen wat nodig is, nooit telefoonnummer, voorraad, geschiedenis, token of interne id's. */
export async function getMenuView(store: Store, token: string, today: string): Promise<ViewResult> {
  const state = await resolveState(store, token, today);
  if (state.status !== "ok") return { status: state.status };
  const { menu, customer } = state;
  return {
    status: "ok",
    view: {
      snapshotDate: menu.snapshotDate,
      cuisinePreference: customer.cuisinePreference ?? { cuisines: [] },
      voornaam: customer.naam.split(/\s+/)[0],
      weekOf: menu.weekOf,
      validUntil: menu.validUntil,
      keuken: menu.keuken,
      options: menu.options.map(publicOption),
      chosen: menu.chosen,
      notInStock: menu.notInStock,
      rejected: menu.rejected,
      onboardingDone: customer.onboardingDone,
      confirmed: menu.confirmedAt !== undefined,
    },
  };
}

/** Voert een wijziging uit onder het slot van de klant, op de verse staat van het menu. */
/** Voor andere servicebestanden: voert een wijziging uit onder het slot van de klant. */
export async function mutate(
  store: Store,
  token: string,
  today: string,
  run: (state: { menu: WeeklyMenu; customer: Customer }) => Promise<ActionResult>,
): Promise<ActionResult> {
  const first = await resolveState(store, token, today);
  if (first.status !== "ok") return { ok: false, reason: first.status };
  return locks.run(first.customer.id, async () => {
    const state = await resolveState(store, token, today);
    if (state.status !== "ok") return { ok: false, reason: state.status };
    return run(state);
  });
}

/** De prijsdatum van het gekozen mandje van een menu (bij oudere menu's zonder datum per optie: die van het menu). */
export function chosenPriceDate(menu: WeeklyMenu): string {
  return menu.options[menu.chosen]?.priceDate ?? menu.snapshotDate;
}

const knownIngredients = (ctx: ServiceContext, ids: string[]) =>
  [...new Set(ids)].filter((id) => Object.hasOwn(ctx.catalog.ingredients, id)).slice(0, MAX_INGREDIENT_IDS);

/**
 * Rekent alle opties opnieuw door met de huidige prijzen en de keuzes van de klant. Als de prijssnapshot sinds het
 * genereren is vernieuwd, wordt het menu op zijn plaats opnieuw geprijsd (het token blijft werken).
 */
/** Voor andere servicebestanden: herberekent alle opties met de huidige prijzen en keuzes van de klant. */
export function reprice(
  menu: WeeklyMenu,
  customer: Customer,
  ctx: ServiceContext,
): { ok: true; repriced: boolean } | { ok: false; reason: string } {
  let options: MenuOption[];
  try {
    options = menu.options.map((o) =>
      recomputeOption(ctx, customer.stock, o.recipeIds, menu.notInStock, menu.rejected),
    );
  } catch (error) {
    if (error instanceof NoProductsError) return { ok: false, reason: "producten niet meer beschikbaar" };
    if (error instanceof UnknownRecipeError) return { ok: false, reason: "recept niet meer beschikbaar" };
    throw error;
  }
  // De 7-dagenregel geldt per mandje: het gekozen mandje moet vers zijn, een ander mandje met een oud product niet.
  const isFresh = (o: MenuOption) => isPriceDateFresh(o.priceDate ?? ctx.snapshotDate, ctx.today);
  const chosenOption = options[menu.chosen];
  if (!chosenOption || !isFresh(chosenOption)) return { ok: false, reason: "prijzen verouderd" };
  // Oude niet-gekozen opties vallen weg, zodat de klant geen optie ziet die bij bevestigen zou falen.
  options = options.filter(isFresh);
  menu.chosen = options.indexOf(chosenOption);
  menu.options = options;
  const snapshotDate = optionsPriceDate(options, ctx.snapshotDate);
  const repriced = menu.snapshotDate !== snapshotDate;
  menu.snapshotDate = snapshotDate;
  return { ok: true, repriced };
}

export async function chooseOption(
  store: Store,
  token: string,
  index: number,
  today: string,
): Promise<ActionResult> {
  return mutate(store, token, today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };
    if (!Number.isInteger(index) || index < 0 || index >= menu.options.length) {
      return { ok: false, reason: "optie bestaat niet" };
    }
    menu.chosen = index;

    const recipeIds = menu.options[index].recipeIds;
    const entry = customer.history.find((h) => h.weekOf === menu.weekOf);
    if (entry) entry.recipeIds = recipeIds;
    else customer.history.push({ weekOf: menu.weekOf, keuken: menu.keuken, recipeIds });

    await store.saveMenu(menu);
    await store.saveCustomer(customer);
    await track(store, customer.id, menu.id, "optie_gekozen");
    return { ok: true, menu, repriced: false };
  });
}

/** De klant geeft aan welke voorraad hij niet in huis heeft; alle opties worden daarmee opnieuw berekend. */
export async function setNotInStock(
  store: Store,
  token: string,
  ingredientIds: string[],
  ctx: ServiceContext,
): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };
    menu.notInStock = knownIngredients(ctx, ingredientIds);
    const result = reprice(menu, customer, ctx);
    if (!result.ok) return result;
    await store.saveMenu(menu);
    return { ok: true, menu, repriced: result.repriced };
  });
}

/** De klant wijst vervangende producten af: die staan dan niet meer in het mandje en koopt hij zelf. */
export async function rejectSubstitutions(
  store: Store,
  token: string,
  ingredientIds: string[],
  ctx: ServiceContext,
): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };
    menu.rejected = knownIngredients(ctx, ingredientIds);
    const result = reprice(menu, customer, ctx);
    if (!result.ok) return result;
    await store.saveMenu(menu);
    return { ok: true, menu, repriced: result.repriced };
  });
}

/**
 * Verwerkt de cold-start-checklist (eenmalig): aangevinkte staples worden voorraad en het menu wordt herberekend.
 * Het menu wordt eerst opgeslagen en de klant (met `onboardingDone`) als laatste, zodat een crash ertussen bij een
 * nieuwe poging gewoon opnieuw wordt doorgerekend.
 */
export async function completeOnboarding(
  store: Store,
  token: string,
  haveIds: string[],
  ctx: ServiceContext,
): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: false, reason: "al bevestigd" };
    if (customer.onboardingDone) return { ok: true, menu, repriced: false };

    const ids = knownIngredients(ctx, haveIds);
    customer.stock = [
      ...customer.stock.filter((e) => !ids.includes(e.ingredientId)),
      ...stockFromChecklist(ids, ctx.catalog, ctx.today),
    ];
    customer.onboardingDone = true;
    menu.notInStock = menu.notInStock.filter((id) => !ids.includes(id));
    const result = reprice(menu, customer, ctx);
    if (!result.ok) return result;

    await store.saveMenu(menu);
    await store.saveCustomer(customer);
    await track(store, customer.id, menu.id, "onboarding_klaar");
    return { ok: true, menu, repriced: result.repriced };
  });
}

/**
 * De klant gaat naar AH: het getoonde mandje telt als aankoop en het restant komt in de voorraad.
 * Eenmalig per menu. Zijn de prijzen van het menu verouderd, dan wordt het eerst herprijsd en nog niet bevestigd
 * (`repriced: true` en `confirmedAt` leeg), zodat de klant de nieuwe prijzen ziet. Boekt af op de opgeslagen dekking en het opgeslagen mandje, niet op nieuwe prijzen.
 * De klant wordt eerst opgeslagen, met het menu-id in `settledMenuIds`: faalt het opslaan van het menu daarna,
 * dan boekt een nieuwe poging niet nog een keer af.
 */
export async function confirmMenu(store: Store, token: string, ctx: ServiceContext): Promise<ActionResult> {
  return mutate(store, token, ctx.today, async ({ menu, customer }) => {
    if (menu.confirmedAt !== undefined) return { ok: true, menu, repriced: false };

    // Een menu is 7 dagen geldig en kan met oude prijzen zijn gemaakt: dan eerst opnieuw prijzen en laten zien.
    if (!isPriceDateFresh(chosenPriceDate(menu), ctx.today)) {
      const result = reprice(menu, customer, ctx);
      if (!result.ok) return result;
      await store.saveMenu(menu);
      return { ok: true, menu, repriced: true };
    }

    if (!customer.settledMenuIds?.includes(menu.id)) {
      const option = menu.options[menu.chosen];
      const adjusted = customer.stock.filter((e) => !menu.notInStock.includes(e.ingredientId));
      customer.stock = settleStock(adjusted, option.coverage, option.basket, ctx.catalog.ingredients, ctx.today);
      customer.settledMenuIds = [...(customer.settledMenuIds ?? []), menu.id].slice(-MAX_SETTLED_MENUS);
      await store.saveCustomer(customer);
    }

    menu.confirmedAt = now();
    await store.saveMenu(menu);
    await track(store, customer.id, menu.id, "bevestigd");
    return { ok: true, menu, repriced: false };
  });
}

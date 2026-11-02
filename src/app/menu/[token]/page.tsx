import type { Metadata } from "next";
import { headers } from "next/headers";
import { cuisineLabel } from "@/lib/algorithm/select";
import { loadContext } from "@/lib/context";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { formatCuisines, formatDateNl, formatEuro } from "@/lib/format";
import { getStore } from "@/lib/store/instance";
import { coldStartChecklist } from "@/lib/weekly/coldstart";
import type { MenuView, PublicMenuOption } from "@/lib/weekly/types";
import { getMenuView } from "@/lib/weekly/service";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { noticeText } from "@/lib/web/messages";
import { getSwapSuggestions } from "@/lib/weekly/swap";
import { recordView } from "@/lib/weekly/tracking";
import { answerPoll, answerPrice, choose, chooseCuisines, confirm, saveOnboarding, saveReview, swap } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Je weekmenu", robots: { index: false, follow: false } };

const MAX_TOKEN_LENGTH = 200;
/** Zoveel wisselvoorstellen tonen we: de goedkoopste eerst. */
const SWAP_SHOWN = 12;
/** Pas bij zoveel overblijvende verse producten noemen we verspilling. */
const MIN_WASTE_SHOWN = 0.5;
const button = "w-full rounded-xl px-4 py-3.5 text-base font-semibold";
const primary = `${button} bg-emerald-700 text-white active:bg-emerald-800`;
const secondary = `${button} border border-current/30`;
const card = "rounded-2xl border border-current/15 bg-white/60 p-4 dark:bg-white/5";

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-xl space-y-4 px-4 py-6">{children}</main>;
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <Shell>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-base/7">{text}</p>
    </Shell>
  );
}

export default async function MenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ m?: string; wissel?: string }>;
}) {
  const { token: raw } = await params;
  const { m, wissel } = await searchParams;
  const token = raw.slice(0, MAX_TOKEN_LENGTH);
  const key = clientKeyFrom(await headers());
  const guard = getGuard();

  if (!guard.admit(key).allowed) {
    return <Message title="Even geduld" text="Er zijn te veel verzoeken gedaan. Probeer het over een paar minuten opnieuw." />;
  }

  const ctx = loadContext();
  const result = await getMenuView(getStore(), token, ctx.today);
  if (result.status !== "ok") {
    guard.recordFailure(key);
    const texts = {
      ongeldig: "Deze link is niet geldig. Controleer of je de hele link uit het WhatsApp-bericht hebt gebruikt.",
      verlopen: "Deze link is verlopen. Je krijgt vrijdag weer een nieuw menu.",
      vervangen: "Dit menu is vervangen door een nieuwer menu. Gebruik de nieuwste link in je WhatsApp-berichten.",
    } as const;
    return <Message title="Je weekmenu" text={texts[result.status]} />;
  }

  await recordView(getStore(), token, ctx.today);
  const view = result.view;
  const allRecipes = loadRecipes();
  const recipes = new Map(allRecipes.map((r) => [r.id, r.naam]));
  const ingredients = loadIngredients();
  const name = (id: string) => ingredients[id]?.naam ?? id;
  const notice = noticeText(m);
  const option = view.options[view.chosen];
  const chosenKeuken = cuisineLabel(allRecipes.filter((r) => option.recipeIds.includes(r.id)));
  const swapping =
    !view.confirmed && wissel !== undefined && option.recipeIds.includes(wissel.slice(0, MAX_TOKEN_LENGTH))
      ? await getSwapSuggestions(getStore(), token, wissel.slice(0, MAX_TOKEN_LENGTH), ctx)
      : null;
  const checklist = coldStartChecklist(loadRecipes(), ingredients);

  return (
    <Shell>
      <header>
        <p className="text-sm opacity-70">Week van {formatDateNl(view.weekOf)} · {formatCuisines(chosenKeuken)}</p>
        <h1 className="text-2xl font-semibold">Hoi {view.voornaam}!</h1>
        <p className="text-sm opacity-70">Deze link werkt t/m {formatDateNl(view.validUntil)}.</p>
      </header>

      {notice && (
        <p
          role="status"
          className={`rounded-xl px-4 py-3 text-sm ${notice.tone === "ok" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}
        >
          {notice.text}
        </p>
      )}

      {!view.onboardingDone && !view.confirmed && (
        <Onboarding token={token} checklist={checklist} name={name} />
      )}

      {!view.confirmed && (
        <Cuisines token={token} preference={view.cuisinePreference} kitchens={[...new Set(allRecipes.map((r) => r.keuken))].sort()} />
      )}

      {view.options.length > 1 && !view.confirmed && (
        <section className="space-y-2" aria-label="Opties">
          <h2 className="text-lg font-semibold">Kies je menu</h2>
          {view.options.map((o, i) => (
            <OptionCard key={i} token={token} index={i} option={o} chosen={i === view.chosen} recipes={recipes} />
          ))}
        </section>
      )}
      {(view.options.length === 1 || view.confirmed) && (
        <section className={card}>
          <Recipes option={option} recipes={recipes} />
          <p className="mt-2 text-lg font-semibold">{formatEuro(option.cost)}</p>
        </section>
      )}

      {!view.confirmed && (
        <Swap token={token} option={option} recipes={allRecipes} swapping={swapping?.ok ? swapping : null} wissel={wissel} />
      )}

      <Savings option={option} snapshotDate={view.snapshotDate} reference={ctx.reference} />

      {!view.confirmed && <Review token={token} view={view} name={name} />}

      <Action token={token} view={view} option={option} />

      <ShoppingList option={option} />

      {view.confirmed && <PriceCheck token={token} quoted={option.cost} />}

      {view.confirmed && <Poll token={token} />}

      <footer className="pt-4 text-xs opacity-70">
        Prijzen zijn een momentopname van {formatDateNl(view.snapshotDate)} en kunnen afwijken in de winkel.
        Je betaalt zelf in de AH-app. <a className="underline" href="/privacy">Privacy</a> ·{" "}
        <a className="underline" href="/voorwaarden">Voorwaarden</a>
      </footer>
    </Shell>
  );
}

function Recipes({ option, recipes }: { option: PublicMenuOption; recipes: Map<string, string> }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-base">
      {option.recipeIds.map((id) => (
        <li key={id}>{recipes.get(id) ?? id}</li>
      ))}
    </ol>
  );
}

function OptionCard({
  token,
  index,
  option,
  chosen,
  recipes,
}: {
  token: string;
  index: number;
  option: PublicMenuOption;
  chosen: boolean;
  recipes: Map<string, string>;
}) {
  return (
    <form action={choose} className={`${card} ${chosen ? "border-emerald-700 ring-2 ring-emerald-700" : ""}`}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="option" value={index} />
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold uppercase tracking-wide opacity-70">
          {index === 0 ? "Beste keuze" : `Alternatief ${index}`}
        </span>
        <span className="text-lg font-semibold">{formatEuro(option.cost)}</span>
      </div>
      <div className="mt-2"><Recipes option={option} recipes={recipes} /></div>
      {chosen ? (
        <p className="mt-3 text-sm font-semibold text-emerald-800 dark:text-emerald-400">Gekozen</p>
      ) : (
        <button type="submit" className={`${secondary} mt-3`}>Kies deze</button>
      )}
    </form>
  );
}

const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Cuisines({
  token,
  preference,
  kitchens,
}: {
  token: string;
  preference: { cuisines: string[]; single?: boolean };
  kitchens: string[];
}) {
  const [first, second] = preference.cuisines;
  const select = (name: string, label: string, value: string | undefined, blank?: string) => (
    <select name={name} aria-label={label} defaultValue={value ?? ""} className="min-h-11 rounded-lg border border-current/30 bg-transparent px-2">
      {blank !== undefined && <option value="">{blank}</option>}
      {kitchens.map((k) => (
        <option key={k} value={k}>{ucfirst(k)}</option>
      ))}
    </select>
  );
  const current =
    preference.cuisines.length === 2
      ? `Nu: ${ucfirst(first)} en ${ucfirst(second)}`
      : preference.cuisines.length === 1
        ? `Nu: alleen ${ucfirst(first)}`
        : preference.single
          ? "Nu: één keuken, de voordeligste"
          : "Nu: verras me";
  const secondDefault = second ?? kitchens.find((k) => k !== (first ?? kitchens[0]));
  return (
    <form action={chooseCuisines} className={`${card} space-y-3`}>
      <input type="hidden" name="token" value={token} />
      <h2 className="text-lg font-semibold">Welke keuken(s) wil je?</h2>
      <p className="text-sm/6 opacity-80">
        {current}. Standaard kiezen wij de voordeligste mix van hoogstens 2 keukens. We onthouden je keuze voor de
        volgende weken.
      </p>
      <fieldset className="space-y-2">
        <legend className="sr-only">Kies hoeveel keukens</legend>
        <button type="submit" name="mode" value="vrij" className={secondary}>Verras me</button>
        <div className="flex flex-wrap items-center gap-2">
          {select("cuisine", "Welke keuken", preference.cuisines.length === 1 ? first : undefined, "De voordeligste")}
          <button type="submit" name="mode" value="een" className="min-h-11 flex-1 rounded-xl border border-current/30 px-4 font-semibold">
            Eén keuken
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {select("cuisineA", "Eerste keuken", first ?? kitchens[0])}
          <span>en</span>
          {select("cuisineB", "Tweede keuken", secondDefault)}
          <button type="submit" name="mode" value="twee" className="min-h-11 flex-1 rounded-xl border border-current/30 px-4 font-semibold">
            Twee keukens
          </button>
        </div>
      </fieldset>
      <p className="text-xs opacity-70">Je menu hieronder wordt dan opnieuw samengesteld; een eerdere optie of wissel vervalt.</p>
    </form>
  );
}

function Swap({
  token,
  option,
  recipes,
  swapping,
  wissel,
}: {
  token: string;
  option: PublicMenuOption;
  recipes: { id: string; naam: string; keuken: string }[];
  swapping: { suggestions: { recipeId: string; extraCost: number; wasteValue: number }[] } | null;
  wissel: string | undefined;
}) {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  return (
    <section id="wissel" className={`${card} space-y-2`}>
      <h2 className="text-lg font-semibold">Zelf een recept wisselen</h2>
      <p className="text-sm/6 opacity-80">
        Je mag recepten mixen, ook uit verschillende keukens. We laten zien wat een wissel kost.
      </p>
      <ul className="space-y-1">
        {option.recipeIds.map((id) => (
          <li key={id} className="flex min-h-11 items-center justify-between gap-3">
            <span>{byId.get(id)?.naam ?? id}</span>
            {wissel === id ? (
              <a href="?" className="text-sm underline">Sluiten</a>
            ) : (
              <a href={`?wissel=${encodeURIComponent(id)}#wissel`} className="rounded-lg border border-current/30 px-3 py-2 text-sm font-semibold">
                Wissel
              </a>
            )}
          </li>
        ))}
      </ul>
      {swapping && wissel && (
        <div className="space-y-2 border-t border-current/15 pt-3">
          <p className="text-sm font-semibold">Vervang {byId.get(wissel)?.naam ?? wissel} door:</p>
          {swapping.suggestions.slice(0, SWAP_SHOWN).map((s) => (
            <form key={s.recipeId} action={swap} className="flex items-center justify-between gap-3 rounded-lg border border-current/15 p-3">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="replaceId" value={wissel} />
              <input type="hidden" name="withId" value={s.recipeId} />
              <span className="text-sm">
                <span className="block font-semibold">{byId.get(s.recipeId)?.naam ?? s.recipeId}</span>
                <span className="block capitalize opacity-70">{byId.get(s.recipeId)?.keuken}</span>
                <span className="block opacity-80">
                  {extraCostText(s.extraCost)}
                  {s.wasteValue >= MIN_WASTE_SHOWN ? `, ongeveer ${formatEuro(s.wasteValue)} extra aan verse producten blijft over` : ""}
                </span>
              </span>
              <button type="submit" className="shrink-0 rounded-lg border border-current/30 px-3 py-2 text-sm font-semibold">Kies</button>
            </form>
          ))}
        </div>
      )}
    </section>
  );
}

function extraCostText(extra: number): string {
  if (extra > 0) return `${formatEuro(extra)} duurder`;
  if (extra < 0) return `${formatEuro(-extra)} goedkoper`;
  return "zelfde prijs";
}

function Savings({
  option,
  snapshotDate,
  reference,
}: {
  option: PublicMenuOption;
  snapshotDate: string;
  reference: { datum: string };
}) {
  const s = option.savings;
  if (!s || s.percentage <= 0) return null;
  const helloFresh = Math.round((s.basketPerPortion + s.perPortion) * 100) / 100;
  return (
    <p className={`${card} text-sm/6`}>
      <strong>{formatEuro(s.basketPerPortion)} per portie</strong>, ongeveer {s.percentage}% goedkoper dan HelloFresh
      ({formatEuro(helloFresh)} per portie, gecontroleerd op {formatDateNl(reference.datum)}). Beide
      prijzen zonder bezorging; AH-prijzen van {formatDateNl(snapshotDate)}. Bonussen komen in je AH-mandje nog van het bedrag af. Wat je al in huis hebt zit niet in het mandje en telt dus niet mee.
    </p>
  );
}

function Onboarding({
  token,
  checklist,
  name,
}: {
  token: string;
  checklist: string[];
  name: (id: string) => string;
}) {
  return (
    <form action={saveOnboarding} className={`${card} space-y-3`}>
      <input type="hidden" name="token" value={token} />
      <h2 className="text-lg font-semibold">Wat heb je al in huis?</h2>
      <p className="text-sm/6 opacity-80">
        Vink aan wat je nog hebt, dan kopen we het niet dubbel. We gaan uit van een volle, gewone verpakking.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {checklist.map((id) => (
          <label key={id} className="flex min-h-11 items-center gap-2 rounded-lg border border-current/15 px-3">
            <input type="checkbox" name="have" value={id} className="size-5 shrink-0" />
            <span>{name(id)}</span>
          </label>
        ))}
      </div>
      <button type="submit" className={secondary}>Opslaan en prijzen bijwerken</button>
    </form>
  );
}

function Review({ token, view, name }: { token: string; view: MenuView; name: (id: string) => string }) {
  const stockIds = new Set(view.notInStock);
  const rejectedIds = new Set(view.rejected);
  const substitutions = new Map<string, string>();
  const supplies = new Map<string, number>();
  for (const o of view.options) {
    for (const item of o.review) {
      if (item.type === "substitutie") {
        substitutions.set(item.ingredientId, o.shoppingList.find((l) => l.ingredientId === item.ingredientId)?.name ?? "");
      } else {
        supplies.set(item.ingredientId, Math.round(item.elapsedFraction * 100));
      }
    }
  }
  for (const id of stockIds) if (!supplies.has(id)) supplies.set(id, -1);
  for (const id of rejectedIds) if (!substitutions.has(id)) substitutions.set(id, "");
  if (supplies.size === 0 && substitutions.size === 0) return null;

  return (
    <form action={saveReview} className={`${card} space-y-3`}>
      <input type="hidden" name="token" value={token} />
      <h2 className="text-lg font-semibold">Even controleren</h2>
      {supplies.size > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm/6 opacity-80">
            We gaan ervan uit dat je dit nog hebt van vorige weken. Vink aan als dat niet zo is.
          </legend>
          {[...supplies.keys()].map((id) => (
            <label key={id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="notInStock" value={id} defaultChecked={stockIds.has(id)} className="size-5 shrink-0" />
              <span>Ik heb {name(id)} niet meer in huis</span>
            </label>
          ))}
        </fieldset>
      )}
      {substitutions.size > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm/6 opacity-80">
            Voor deze ingrediënten hebben we een vervanger gekozen. Vink aan als je het zelf regelt.
          </legend>
          {[...substitutions].map(([id, product]) => (
            <label key={id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="rejected" value={id} defaultChecked={rejectedIds.has(id)} className="size-5 shrink-0" />
              <span>
                Ik regel {name(id)} zelf{product ? ` (nu: ${product})` : ""}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <button type="submit" className={secondary}>Opslaan en prijzen bijwerken</button>
    </form>
  );
}

function Action({ token, view, option }: { token: string; view: MenuView; option: PublicMenuOption }) {
  if (option.url === null) {
    if (view.confirmed) return <p className={card}>Alles voor dit menu heb je al in huis. Je hoeft niets te kopen.</p>;
    return (
      <form action={confirm} className="space-y-2">
        <input type="hidden" name="token" value={token} />
        <p className={card}>Alles voor dit menu heb je al in huis. Je hoeft niets te kopen.</p>
        <button type="submit" className={primary}>Ik ga dit koken</button>
      </form>
    );
  }
  if (view.confirmed) {
    return (
      <a href={option.url} className={`${primary} block text-center`}>
        Open opnieuw in Albert Heijn
      </a>
    );
  }
  return (
    <form action={confirm} className="space-y-2">
      <input type="hidden" name="token" value={token} />
      <button type="submit" className={primary}>Open in Albert Heijn · ca. {formatEuro(option.cost)}</button>
      <p className="text-xs opacity-70">Je mandje wordt gevuld in de AH-app. Controleer het daar en betaal zelf.</p>
    </form>
  );
}

function PriceCheck({ token, quoted }: { token: string; quoted: number }) {
  const answers = [
    ["klopt", "Ja, ongeveer hetzelfde"],
    ["iets-anders", "Een beetje anders"],
    ["veel-anders", "Heel anders"],
  ];
  return (
    <form action={answerPrice} className={`${card} space-y-2`}>
      <input type="hidden" name="token" value={token} />
      <h2 className="text-lg font-semibold">Klopte het bedrag?</h2>
      <p className="text-sm/6 opacity-80">
        Wij zeiden ongeveer {formatEuro(quoted)}. Hoeveel stond er in je AH-mandje? Zo leren we hoe nauwkeurig onze prijzen zijn.
      </p>
      {answers.map(([value, label]) => (
        <label key={value} className="flex min-h-11 items-center gap-3">
          <input type="radio" name="answer" value={value} required className="size-5 shrink-0" />
          <span>{label}</span>
        </label>
      ))}
      <label className="flex min-h-11 items-center gap-3">
        <span>Bedrag in AH (optioneel) €</span>
        <input
          type="text"
          name="amount"
          inputMode="decimal"
          maxLength={7}
          placeholder="18,40"
          className="min-h-11 w-28 rounded-lg border border-current/30 bg-transparent px-2"
        />
      </label>
      <button type="submit" className={secondary}>Versturen</button>
    </form>
  );
}

function Poll({ token }: { token: string }) {
  const answers = [
    ["nee", "Niets, dan stop ik"],
    ["2.5", "€ 2,50 per maand"],
    ["5", "€ 5 per maand"],
    ["7.5", "€ 7,50 per maand"],
  ];
  return (
    <form action={answerPoll} className={`${card} space-y-2`}>
      <input type="hidden" name="token" value={token} />
      <h2 className="text-lg font-semibold">Een korte vraag</h2>
      <p className="text-sm/6 opacity-80">
        Stel dat dit na de pilot niet meer gratis is: wat zou je hier per maand redelijk voor vinden? Dit is alleen een
        peiling, er wordt niets afgeschreven.
      </p>
      {answers.map(([value, label]) => (
        <label key={value} className="flex min-h-11 items-center gap-3">
          <input type="radio" name="answer" value={value} required className="size-5 shrink-0" />
          <span>{label}</span>
        </label>
      ))}
      <button type="submit" className={secondary}>Versturen</button>
    </form>
  );
}

function ShoppingList({ option }: { option: PublicMenuOption }) {
  if (option.shoppingList.length === 0) return null;
  return (
    <details className={card}>
      <summary className="min-h-11 cursor-pointer text-base font-semibold">Werkt de knop niet? Gebruik de afvinklijst</summary>
      <ul className="mt-2 space-y-1">
        {option.shoppingList.map((line) => (
          <li key={`${line.ingredientId}:${line.productId}`}>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" aria-label={`${line.count}× ${line.name}`} className="size-5 shrink-0" />
              <span>{line.count}× {line.name} <span className="opacity-60">({formatEuro(line.lineCost)})</span></span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}

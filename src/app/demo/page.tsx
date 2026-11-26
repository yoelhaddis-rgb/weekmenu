import { exceedsAvoided, parseAvoided } from "@/lib/avoid";
import { parseDiet, type Diet } from "@/lib/diet";
import { DietFields } from "./diet-fields";
import { AvoidFields, avoidOptions } from "./avoid-fields";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { cuisineLabel } from "@/lib/algorithm/select";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import {
  MAX_DEMO_CUISINES,
  demoContext,
  demoPriceDate,
  exceedsDemoCuisines,
  getDemoMenu,
  parseDemoCount,
  parseDemoCuisines,
  reuseHighlights,
} from "@/lib/demo";
import { formatCuisines, formatDateNl, formatEuro } from "@/lib/format";
import { linkAttrs, siteConfig } from "@/lib/site";
import { AllergyNotice } from "@/app/allergy-notice";
import { swapHref } from "@/lib/swap";
import type { MenuOption } from "@/lib/weekly/types";
import { pickHref } from "@/lib/recipe-detail";
import { PriceNotice } from "../price-notice";
import { RecipePhoto } from "../recipe-photo";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Demo",
  description: "Probeer het weekmenu: 2 tot 6 recepten voor 2 personen, met een AH-mandje waarvan de verpakkingen opgaan.",
};

const AH_PREFIX = "https://www.ah.nl/";
const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-terra text-on-terra active:bg-terra-dark`;
const secondary = `${button} border border-soft/80 bg-card text-ink`;
const card = "rounded-2xl border border-line bg-card p-4";
const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ k?: string | string[]; dieet?: string | string[]; niet?: string | string[]; n?: string | string[] }> }) {
  const guard = getGuard();
  if (!guard.admit(clientKeyFrom(await headers())).allowed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-xl font-semibold">Even geduld</h1>
        <p className="text-base/7">Er zijn te veel verzoeken gedaan. Probeer het over een minuutje opnieuw.</p>
      </main>
    );
  }

  const { k, n, dieet, niet } = await searchParams;
  const count = parseDemoCount(n);
  const diet = parseDiet(dieet);
  const allRecipes = loadRecipes();
  const ingredients = loadIngredients();
  const avoid = parseAvoided(niet, Object.keys(ingredients));
  const kitchens = [...new Set(allRecipes.map((r) => r.keuken))].sort();
  const cuisines = parseDemoCuisines(k, kitchens);
  const tooMany = exceedsDemoCuisines(k, kitchens);

  const ctx = demoContext();
  const menu = getDemoMenu(cuisines, undefined, count, undefined, diet, avoid);
  const priceDate = demoPriceDate(menu?.options ?? [], ctx);
  const { feedbackUrl } = siteConfig();

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-8">
      <header className="max-w-[44rem] space-y-2">
        <h1 className="text-4xl/[1.05] font-bold tracking-tight">Laat je verrassen</h1>
        <p className="text-base/7 text-soft">
          Een voorbeeldweek voor 2 personen, berekend op echte AH-prijzen van {formatDateNl(priceDate)}. Je hoeft
          niets in te vullen; alleen als je zelf feedback achterlaat, bewaren we die.
        </p>
      </header>

      <div className="max-w-[44rem]"><PriceNotice snapshotDate={priceDate} /></div>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr] lg:items-start lg:gap-10">
      <div className="space-y-4">
      <Link href={pickHref("/demo/kies", [], undefined, diet, avoid)} className={secondary}>
        Liever zelf je gerechten kiezen?
      </Link>

      <form method="get" className={`${card} space-y-3`}>
        <DietFields diet={diet} />
        <AvoidFields avoid={avoid} options={avoidOptions(ingredients)} />
        {exceedsAvoided(niet, Object.keys(ingredients)) && (
          <p role="status" className="notice">Je gaf meer dan 3 ingrediënten op die je niet lust; we gebruikten de eerste 3.</p>
        )}
        <h2 className="text-lg font-semibold">Welke keuken(s) wil je?</h2>
        <p className="text-sm/6 text-soft">
          Kies er hoogstens {MAX_DEMO_CUISINES}, of kies niets en laat ons de voordeligste mix zoeken.
        </p>
        {tooMany && (
          <p role="status" className="notice">
            Je koos er meer dan {MAX_DEMO_CUISINES}; we gebruikten de eerste {MAX_DEMO_CUISINES}.
          </p>
        )}
        <fieldset className="grid grid-cols-2 gap-1">
          <legend className="sr-only">Keukens</legend>
          {kitchens.map((kitchen) => (
            <label key={kitchen} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="k"
                value={kitchen}
                defaultChecked={cuisines.includes(kitchen)}
                className="size-5 shrink-0"
              />
              <span>{ucfirst(kitchen)}</span>
            </label>
          ))}
        </fieldset>
        <label className="block space-y-1">
          <span className="block font-semibold">Hoeveel gerechten?</span>
          <select
            name="n"
            defaultValue={String(count)}
            className="min-h-11 w-full rounded-lg border border-soft/80 bg-card px-3"
          >
            {Array.from({ length: MAX_RECIPES_PER_MENU - MIN_RECIPES_PER_MENU + 1 }, (_, i) => MIN_RECIPES_PER_MENU + i).map((c) => (
              <option key={c} value={c}>{c} gerechten voor 2 personen</option>
            ))}
          </select>
        </label>
        <button type="submit" className={primary}>Toon mijn menu</button>
      </form>
      </div>

      <div className="space-y-6">

      {menu === null ? (
        <p className={card}>Met deze keuze is er geen menu van {count} recepten mogelijk. Kies minder recepten of een andere combinatie{diet !== "alles" ? ", of kies een ander filter" : ""}{avoid.length > 0 ? ", of haal een ingrediënt uit je lijst met wat je niet lust" : ""}.</p>
      ) : (
        <>
          <section className="space-y-3" aria-label="Menu&apos;s">
            <h2 className="text-lg font-semibold">
              {formatCuisines(cuisineLabel(allRecipes.filter((r) => menu.options[0].recipeIds.includes(r.id))))}
            </h2>
            {menu.options.map((option, index) => (
              <Option
                key={option.recipeIds.join("+")}
                option={option}
                index={index}
                recipes={allRecipes}
                ingredients={ingredients}
                snapshotDate={option.priceDate ?? priceDate}
                diet={diet}
                avoid={avoid}
              />
            ))}
          </section>
          <p className="text-sm/6 text-soft">
            Zout, peper en water reken we als basis; die staan niet in de recepten. Bereidingsstappen zitten er nog niet
            bij: de gerechten zijn bewust eenvoudig.
          </p>
        </>
      )}

      </div>
      </div>

      <section className="max-w-[44rem] space-y-2">
        <h2 className="text-lg font-semibold">Wat vind je ervan?</h2>
        <p className="text-sm/6 text-soft">
          Dit is een experiment. Zou je dit elke week willen gebruiken, en wat mist er? Elke reactie helpt.
        </p>
        {feedbackUrl && (
          <a {...linkAttrs(feedbackUrl, "/demo")} className={primary}>
            Geef je reactie
          </a>
        )}
      </section>

      <AllergyNotice feedbackUrl={feedbackUrl} source="/demo" />

      <footer className="space-y-2 pt-4 text-xs/5 text-soft">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(priceDate)} en kunnen in de winkel of de AH-app
          afwijken. Weekmenu is niet verbonden aan Albert Heijn.
        </p>
        <p>
          <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </footer>
    </main>
  );
}

function Option({
  option,
  index,
  recipes,
  ingredients,
  snapshotDate,
  diet,
  avoid,
}: {
  option: MenuOption;
  index: number;
  recipes: ReturnType<typeof loadRecipes>;
  ingredients: ReturnType<typeof loadIngredients>;
  snapshotDate: string;
  diet: Diet;
  avoid: string[];
}) {
  const chosen = option.recipeIds.map((id) => recipes.find((r) => r.id === id)!);
  const reuse = reuseHighlights(option.recipeIds, option.shoppingList, recipes, ingredients);
  const safeUrl = option.url !== null && option.url.startsWith(AH_PREFIX) ? option.url : null;

  return (
    <details open={index === 0} className={card}>
      <summary className="min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-olive">
            {index === 0 ? "Beste keuze" : `Alternatief ${index}`} <span className="font-normal text-soft">(open of dicht)</span>
          </span>
          <span className="text-right">
            <span className="block font-display text-2xl font-bold tabular-nums">ca. {formatEuro(option.cost)}</span>
            <span className="block text-xs opacity-70">{formatEuro(option.perPortion)} per portie</span>
          </span>
        </span>
        <span className="mt-1 block text-base">{chosen.map((r) => r.naam).join(", ")}</span>
      </summary>

      <div className="mt-3 space-y-4">
        <p className="text-sm/6">
          <strong>{formatEuro(option.perPortion)} per portie</strong>, zonder bezorging; AH-prijzen van {formatDateNl(snapshotDate)}.
          Je koopt hele verpakkingen: wat overblijft is voor later en zit niet in een lagere prijs verwerkt. Bonussen komen in
          je AH-mandje nog van het bedrag af.
        </p>

        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Gerechten in dit menu">
          {chosen.map((recipe) => {
            const href = pickHref(`/demo/recept/${recipe.id}`, option.recipeIds, undefined, diet, avoid);
            return (
              <li key={recipe.id} className="flex items-center gap-3 sm:block sm:space-y-2">
                <Link href={href} prefetch={false} tabIndex={-1} aria-hidden="true" className="block w-28 shrink-0 overflow-hidden rounded-xl sm:w-full">
                  <RecipePhoto id={recipe.id} name={recipe.naam} size="card" decorative />
                </Link>
                <div className="min-w-0 space-y-1">
                  <Link href={href} prefetch={false} className="block text-base/6 font-semibold underline underline-offset-2">
                    {recipe.naam}
                  </Link>
                  <Link href={swapHref(option.recipeIds, recipe.id, undefined, { diet, avoid })} prefetch={false} className="inline-flex min-h-11 items-center text-sm underline">
                    Wissel dit gerecht
                    <span className="sr-only">: {recipe.naam} voor een ander gerecht</span>
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-xs/5 text-soft">Tik op een gerecht voor de ingrediënten, stappen en kosten.</p>

        {reuse.length > 0 && (
          <div>
            <h3 className="font-semibold">Slim ingekocht</h3>
            <ul className="mt-1 list-disc pl-5 text-sm/6">
              {reuse.map((h) => (
                <li key={h.ingredientId}>
                  {ucfirst(h.naam)} zit in {h.recipes} recepten: {h.packs === 1 ? "één verpakking" : `${h.packs} verpakkingen`} ({h.product})
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="font-semibold">Boodschappenlijst</h3>
          <ul className="mt-1 space-y-1 text-sm/6">
            {option.shoppingList.map((line) => (
              <li key={`${line.ingredientId}:${line.productId}`} className="flex justify-between gap-3">
                <span>{line.count}× {line.name}</span>
                <span className="shrink-0 opacity-70">{formatEuro(line.lineCost)}</span>
              </li>
            ))}
          </ul>
        </div>

        {safeUrl && (
          <div className="space-y-1">
            <a href={safeUrl} className={primary} rel="noopener noreferrer" target="_blank">
              Vul mijn AH-mandje · ca. {formatEuro(option.cost)}
            </a>
            <p className="text-xs opacity-70">
              Opent Albert Heijn. Je moet daar zelf ingelogd zijn; controleer het mandje en betaal zelf. Wij zien niets van je account.
            </p>
          </div>
        )}
      </div>
    </details>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { cuisineLabel } from "@/lib/algorithm/select";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import {
  MAX_DEMO_CUISINES,
  demoContext,
  exceedsDemoCuisines,
  getDemoMenu,
  parseDemoCount,
  parseDemoCuisines,
  recipeLines,
  reuseHighlights,
} from "@/lib/demo";
import { formatCuisines, formatDateNl, formatEuro } from "@/lib/format";
import { siteConfig } from "@/lib/site";
import type { MenuOption } from "@/lib/weekly/types";
import { PriceNotice } from "../price-notice";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Demo",
  description: "Probeer het weekmenu: 2 tot 6 recepten voor 2 personen, met een AH-mandje waarvan de verpakkingen opgaan.",
};

const AH_PREFIX = "https://www.ah.nl/";
const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-emerald-700 text-white active:bg-emerald-800`;
const secondary = `${button} border border-current/30`;
const card = "rounded-2xl border border-current/15 bg-white/60 p-4 dark:bg-white/5";
const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ k?: string | string[]; n?: string | string[] }> }) {
  const guard = getGuard();
  if (!guard.admit(clientKeyFrom(await headers())).allowed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-xl font-semibold">Even geduld</h1>
        <p className="text-base/7">Er zijn te veel verzoeken gedaan. Probeer het over een minuutje opnieuw.</p>
      </main>
    );
  }

  const { k, n } = await searchParams;
  const count = parseDemoCount(n);
  const allRecipes = loadRecipes();
  const ingredients = loadIngredients();
  const kitchens = [...new Set(allRecipes.map((r) => r.keuken))].sort();
  const cuisines = parseDemoCuisines(k, kitchens);
  const tooMany = exceedsDemoCuisines(k, kitchens);

  const ctx = demoContext();
  const menu = getDemoMenu(cuisines, undefined, count);
  const { feedbackUrl } = siteConfig();

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <p className="text-sm opacity-70">
          <Link className="underline" href="/">Weekmenu</Link> · demo
        </p>
        <h1 className="text-2xl font-semibold">Jouw weekmenu, zo ziet het eruit</h1>
        <p className="text-sm/6 opacity-80">
          Een voorbeeldweek voor 2 personen, berekend op echte AH-prijzen van {formatDateNl(ctx.snapshotDate)}. Je hoeft
          niets in te vullen en we slaan niets van je op.
        </p>
      </header>

      <PriceNotice snapshotDate={ctx.snapshotDate} />

      <Link href="/demo/kies" className={secondary}>
        Liever zelf je gerechten kiezen?
      </Link>

      <form method="get" className={`${card} space-y-3`}>
        <h2 className="text-lg font-semibold">Welke keuken(s) wil je?</h2>
        <p className="text-sm/6 opacity-80">
          Kies er hoogstens {MAX_DEMO_CUISINES}, of kies niets en laat ons de voordeligste mix zoeken.
        </p>
        {tooMany && (
          <p role="status" className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-900">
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
        <label className="flex min-h-11 items-center justify-between gap-3">
          <span className="font-semibold">Hoeveel gerechten?</span>
          <select
            name="n"
            defaultValue={String(count)}
            className="min-h-11 rounded-lg border border-current/30 bg-transparent px-3"
          >
            {Array.from({ length: MAX_RECIPES_PER_MENU - MIN_RECIPES_PER_MENU + 1 }, (_, i) => MIN_RECIPES_PER_MENU + i).map((c) => (
              <option key={c} value={c}>{c} gerechten voor 2 personen</option>
            ))}
          </select>
        </label>
        <button type="submit" className={secondary}>Toon mijn menu</button>
      </form>

      {menu === null ? (
        <p className={card}>Met deze keuze is er geen menu van {count} recepten mogelijk. Kies minder recepten of een andere combinatie.</p>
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
                snapshotDate={ctx.snapshotDate}
                referenceDate={ctx.reference.datum}
              />
            ))}
          </section>
          <p className="text-sm/6 opacity-80">
            Zout, peper en water reken we als basis; die staan niet in de recepten. Bereidingsstappen zitten er nog niet
            bij: de gerechten zijn bewust eenvoudig.
          </p>
        </>
      )}

      <section className={`${card} space-y-2`}>
        <h2 className="text-lg font-semibold">Wat vind je ervan?</h2>
        <p className="text-sm/6 opacity-80">
          Dit is een experiment. Zou je dit elke week willen gebruiken, en wat mist er? Elke reactie helpt.
        </p>
        {feedbackUrl && (
          <a href={feedbackUrl} className={primary} rel="noopener noreferrer" target="_blank">
            Geef je reactie
          </a>
        )}
      </section>

      <footer className="space-y-2 pt-4 text-xs/5 opacity-70">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(ctx.snapshotDate)} en kunnen in de winkel of de AH-app
          afwijken. De HelloFresh-prijs ({formatEuro(ctx.reference.prijsPerPortie)} per portie, zonder bezorging) is
          gecontroleerd op {formatDateNl(ctx.reference.datum)}. Weekmenu is niet verbonden aan Albert Heijn of
          HelloFresh.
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
  referenceDate,
}: {
  option: MenuOption;
  index: number;
  recipes: ReturnType<typeof loadRecipes>;
  ingredients: ReturnType<typeof loadIngredients>;
  snapshotDate: string;
  referenceDate: string;
}) {
  const chosen = option.recipeIds.map((id) => recipes.find((r) => r.id === id)!);
  const reuse = reuseHighlights(option.recipeIds, option.shoppingList, recipes, ingredients);
  const s = option.savings;
  const safeUrl = option.url !== null && option.url.startsWith(AH_PREFIX) ? option.url : null;

  return (
    <details open={index === 0} className={card}>
      <summary className="min-h-11 cursor-pointer">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold uppercase tracking-wide opacity-70">
            {index === 0 ? "Beste keuze" : `Alternatief ${index}`}
          </span>
          <span className="text-right">
            <span className="block text-lg font-semibold">{formatEuro(option.cost)}</span>
            <span className="block text-xs opacity-70">{formatEuro(option.perPortion)} per portie</span>
          </span>
        </span>
        <span className="mt-1 block text-base">{chosen.map((r) => r.naam).join(" · ")}</span>
      </summary>

      <div className="mt-3 space-y-4">
        {s && s.percentage > 0 && (
          <p className="text-sm/6">
            <strong>{formatEuro(s.basketPerPortion)} per portie</strong>, ongeveer {s.percentage}% goedkoper dan HelloFresh
            ({formatEuro(Math.round((s.basketPerPortion + s.perPortion) * 100) / 100)} per portie op {formatDateNl(referenceDate)}).
            Beide zonder bezorging; AH-prijzen van {formatDateNl(snapshotDate)}. Je koopt hele verpakkingen: wat overblijft
            is voor later en zit niet in een lagere prijs verwerkt. Bonussen komen in je AH-mandje nog van het bedrag af.
          </p>
        )}

        {chosen.map((recipe) => (
          <div key={recipe.id}>
            <h3 className="font-semibold">
              {recipe.naam}
              {recipe.vegetarisch && <span className="ml-2 text-xs font-normal opacity-70">vegetarisch</span>}
            </h3>
            <ul className="mt-1 list-disc pl-5 text-sm/6 opacity-80">
              {recipeLines(recipe, ingredients).map((line, i) => (
                <li key={`${i}:${line}`}>{line}</li>
              ))}
            </ul>
          </div>
        ))}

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

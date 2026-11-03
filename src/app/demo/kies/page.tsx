import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { demoContext } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { leftovers, parsePickedIds, priceOwnPick, SHELF_NOTE, type OwnPick } from "@/lib/pick";
import { siteConfig } from "@/lib/site";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { PriceNotice } from "../../price-notice";
import { RecipePhoto } from "../../recipe-photo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Kies zelf",
  description: "Kies zelf 2 tot 6 gerechten en zie wat je mandje kost, wat je meer betaalt dan de voordeligste mix en wat er overblijft.",
};

const AH_PREFIX = "https://www.ah.nl/";
const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-emerald-700 text-white active:bg-emerald-800`;
const secondary = `${button} border border-current/30`;
const card = "rounded-2xl border border-current/15 bg-white/60 p-4 dark:bg-white/5";
const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default async function PickPage({ searchParams }: { searchParams: Promise<{ r?: string | string[] }> }) {
  const guard = getGuard();
  if (!guard.admit(clientKeyFrom(await headers())).allowed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-xl font-semibold">Even geduld</h1>
        <p className="text-base/7">Er zijn te veel verzoeken gedaan. Probeer het over een minuutje opnieuw.</p>
      </main>
    );
  }

  const { r } = await searchParams;
  const recipes = loadRecipes();
  const ingredients = loadIngredients();
  const requested = [r === undefined ? [] : Array.isArray(r) ? r : [r]].flat();
  const picked = parsePickedIds(r, recipes.map((x) => x.id));
  const tooMany = new Set(requested.filter((id) => recipes.some((x) => x.id === id))).size > MAX_RECIPES_PER_MENU;
  const result = priceOwnPick(picked);
  const kitchens = [...new Set(recipes.map((x) => x.keuken))].sort();
  const ctx = demoContext();
  const { feedbackUrl } = siteConfig();

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <p className="text-sm opacity-70">
          <Link className="underline" href="/">Weekmenu</Link> · <Link className="underline" href="/demo">demo</Link> · kies zelf
        </p>
        <h1 className="text-2xl font-semibold">Kies zelf je gerechten</h1>
        <p className="text-sm/6 opacity-80">
          Kies {MIN_RECIPES_PER_MENU} tot {MAX_RECIPES_PER_MENU} gerechten voor 2 personen. Je ziet meteen wat je mandje
          ongeveer kost, wat je meer betaalt dan bij de voordeligste mix en wat er overblijft. Tik op een gerecht voor foto, uitleg
          en stappen; vink het vakje links aan om het te kiezen. We slaan niets van je op.
        </p>
      </header>

      <PriceNotice snapshotDate={ctx.snapshotDate} />

      {tooMany && (
        <p role="status" className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-900">
          Je koos er meer dan {MAX_RECIPES_PER_MENU}; we gebruikten de eerste {MAX_RECIPES_PER_MENU}.
        </p>
      )}

      {result ? (
        <Result
          result={result}
          recipes={recipes}
          ingredients={ingredients}
          snapshotDate={ctx.snapshotDate}
          reference={ctx.reference}
        />
      ) : (
        <p className={card}>
          {picked.length === 1
            ? `Je koos 1 gerecht. Kies er minstens ${MIN_RECIPES_PER_MENU} en druk op "Bereken mijn mandje".`
            : `Vink hieronder ${MIN_RECIPES_PER_MENU} tot ${MAX_RECIPES_PER_MENU} gerechten aan en druk op "Bereken mijn mandje".`}
        </p>
      )}

      <form method="get" className="space-y-4">
        {/* Standaardknop voor Enter: zonder deze zou Enter op een vakje het eerste recept openen. */}
        <button type="submit" tabIndex={-1} aria-hidden="true" className="sr-only">Bereken mijn mandje</button>
        {kitchens.map((kitchen) => (
          <fieldset key={kitchen} className="space-y-2">
            <legend className="mb-1 text-lg font-semibold">{ucfirst(kitchen)}</legend>
            {recipes
              .filter((x) => x.keuken === kitchen)
              .map((recipe) => (
                <div key={recipe.id} className={`${card} flex items-center gap-1 !p-1`}>
                  <label className="flex size-11 shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      name="r"
                      value={recipe.id}
                      defaultChecked={picked.includes(recipe.id)}
                      aria-label={`Kies ${recipe.naam}`}
                      className="size-5"
                    />
                  </label>
                  <button
                    type="submit"
                    formAction={`/demo/recept/${recipe.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left"
                  >
                    <RecipePhoto id={recipe.id} name={recipe.naam} size="thumb" />
                    <span className="min-w-0">
                      <span className="block font-semibold">{recipe.naam}</span>
                      <span className="text-xs opacity-70">
                        {recipe.tijd ? `ca. ${recipe.tijd} min` : ""}
                        {recipe.tijd && recipe.vegetarisch ? " · " : ""}
                        {recipe.vegetarisch ? "vegetarisch" : ""}
                      </span>
                      <span className="mt-0.5 block text-xs underline">Bekijk recept</span>
                    </span>
                  </button>
                </div>
              ))}
          </fieldset>
        ))}
        <div className="sticky bottom-3">
          <button type="submit" className={primary}>Bereken mijn mandje</button>
        </div>
      </form>

      <section className={`${card} space-y-2`}>
        <h2 className="text-lg font-semibold">Wat vind je ervan?</h2>
        <p className="text-sm/6 opacity-80">
          Dit is een experiment. Zou je zelf gerechten kiezen of liever dat wij de voordeligste mix zoeken? Welke
          allergie of eis zou je hier willen kunnen invullen?
        </p>
        {feedbackUrl && (
          <a href={feedbackUrl} className={secondary} rel="noopener noreferrer" target="_blank">
            Geef je reactie
          </a>
        )}
      </section>

      <footer className="space-y-2 pt-4 text-xs/5 opacity-70">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(ctx.snapshotDate)} en kunnen in de winkel of de AH-app
          afwijken. Afbeeldingen zijn door AI gemaakt en laten niet precies zien hoe het gerecht wordt. Weekmenu is niet
          verbonden aan Albert Heijn of HelloFresh.
        </p>
        <p>
          <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </footer>
    </main>
  );
}

function Result({
  result,
  recipes,
  ingredients,
  snapshotDate,
  reference,
}: {
  result: OwnPick;
  recipes: ReturnType<typeof loadRecipes>;
  ingredients: ReturnType<typeof loadIngredients>;
  snapshotDate: string;
  reference: { prijsPerPortie: number; datum: string };
}) {
  const { pick, cheapest, extra, keukens } = result;
  const s = pick.savings;
  const names = (ids: string[]) => ids.map((id) => recipes.find((x) => x.id === id)?.naam ?? id).join(" · ");
  const left = leftovers(pick.basket.lines, ingredients);
  const safeUrl = pick.url !== null && pick.url.startsWith(AH_PREFIX) ? pick.url : null;
  const count = pick.recipeIds.length;

  return (
    <section className={`${card} space-y-4`} aria-label="Jouw mandje">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Jouw mandje</h2>
        <span className="text-right">
          <span className="block text-lg font-semibold">ca. {formatEuro(pick.cost)}</span>
          <span className="block text-xs opacity-70">{formatEuro(pick.perPortion)} per portie</span>
        </span>
      </div>
      <p className="text-sm/6">{names(pick.recipeIds)}</p>

      <div className="space-y-1">
        <h3 className="font-semibold">Wat betaal je meer?</h3>
        {extra > 0 ? (
          <p className="text-sm/6">
            Zelf kiezen kost ongeveer <strong>{formatEuro(extra)} meer</strong> dan onze voordeligste mix van {count} gerechten
            ({formatEuro(cheapest.cost)}: {names(cheapest.recipeIds)}). Dat is de prijs van je eigen keuze; je kiest ook wat je
            lekker vindt.
          </p>
        ) : (
          <p className="text-sm/6">
            Dit is al zo voordelig als onze voordeligste mix voor {count} gerechten ({formatEuro(cheapest.cost)}).
          </p>
        )}
        <p className="text-xs/5 opacity-70">
          Onze mix combineert hoogstens 2 keukens
          {keukens > 2 ? `; jij koos uit ${keukens} keukens, en dat scheelt al snel in de prijs` : ""}. Prijzen van{" "}
          {formatDateNl(snapshotDate)}.
        </p>
        {s && s.percentage > 0 && (
          <p className="text-sm/6">
            Ten opzichte van HelloFresh ({formatEuro(reference.prijsPerPortie)} per portie op {formatDateNl(reference.datum)}, zonder
            bezorging) ben je met deze keuze nog ongeveer {s.percentage}% goedkoper uit.
          </p>
        )}
      </div>

      <div>
        <h3 className="font-semibold">Wat blijft er over?</h3>
        {left.length === 0 ? (
          <p className="text-sm/6">Bijna niets: je gebruikt de verpakkingen goed op.</p>
        ) : (
          <>
            <p className="text-sm/6 opacity-80">Je koopt hele verpakkingen. Dit blijft over en zit niet in een lagere prijs verwerkt:</p>
            <ul className="mt-1 space-y-1 text-sm/6">
              {left.map((item) => (
                <li key={item.ingredientId} className="flex justify-between gap-3">
                  <span>{ucfirst(item.tekst)}</span>
                  <span className="shrink-0 text-right opacity-70">{SHELF_NOTE[item.houdbaarheid]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs/5 opacity-70">Een indicatie: lees altijd de houdbaarheid op de verpakking.</p>
          </>
        )}
      </div>

      <div>
        <h3 className="font-semibold">Boodschappenlijst</h3>
        <ul className="mt-1 space-y-1 text-sm/6">
          {pick.shoppingList.map((line) => (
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
            Vul mijn AH-mandje · ca. {formatEuro(pick.cost)}
          </a>
          <p className="text-xs opacity-70">
            Opent Albert Heijn. Je moet daar zelf ingelogd zijn; controleer het mandje en betaal zelf. Wij zien niets van je account.
          </p>
        </div>
      )}
    </section>
  );
}

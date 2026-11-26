import { parseAvoided } from "@/lib/avoid";
import { parseDiet } from "@/lib/diet";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { MAX_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { recipeLines } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { DEFAULT_PERSONS, parsePersons, scaleRecipe } from "@/lib/persons";
import { parsePickedIds, recipePriceDate } from "@/lib/pick";
import {
  marginalCost,
  pairSavings,
  parseRecipeId,
  pickHref,
  recipeAloneCost,
  sharedIngredients,
} from "@/lib/recipe-detail";
import { linkAttrs, siteConfig } from "@/lib/site";
import { AllergyNotice } from "@/app/allergy-notice";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { PriceNotice } from "../../../price-notice";
import { RecipePhoto } from "../../../recipe-photo";

export const dynamic = "force-dynamic";

type Params = { id: string };
type Search = { r?: string | string[]; dieet?: string | string[]; niet?: string | string[]; p?: string | string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const recipes = loadRecipes();
  const id = parseRecipeId((await params).id, recipes.map((r) => r.id));
  const recipe = recipes.find((r) => r.id === id);
  return recipe
    ? { title: recipe.naam, description: recipe.beschrijving }
    : { title: "Recept niet gevonden" };
}

const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const secondary = `${button} border border-soft/80 bg-card text-ink`;
const card = "rounded-2xl border border-line bg-card p-4";
const listAnd = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} en ${items[items.length - 1]}`;

export default async function RecipePage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const guard = getGuard();
  if (!guard.admit(clientKeyFrom(await headers())).allowed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-xl font-semibold">Even geduld</h1>
        <p className="text-base/7">Er zijn te veel verzoeken gedaan. Probeer het over een minuutje opnieuw.</p>
      </main>
    );
  }

  const recipes = loadRecipes();
  const ingredients = loadIngredients();
  const recipeId = parseRecipeId((await params).id, recipes.map((r) => r.id));
  if (!recipeId) notFound();
  const recipe = recipes.find((r) => r.id === recipeId)!;

  const query = await searchParams;
  const diet = parseDiet(query.dieet);
  const avoid = parseAvoided(query.niet, Object.keys(ingredients));
  const persons = parsePersons(query.p);
  const selected = parsePickedIds(query.r, recipes.map((r) => r.id));
  const inSelection = selected.includes(recipeId);
  const others = selected.filter((id) => id !== recipeId);
  const othersRecipes = recipes.filter((r) => others.includes(r.id));

  const alone = recipeAloneCost(recipeId, undefined, persons)!;
  // Zit de keuze vol en hoort dit gerecht er niet bij, dan kun je het niet toevoegen: dan tonen we geen "bovenop" vergelijking.
  const comparable = others.length > 0 && others.length < MAX_RECIPES_PER_MENU;
  const extra = comparable ? marginalCost(recipeId, others, undefined, persons)! : null;
  const shared = comparable ? sharedIngredients(recipe, othersRecipes, ingredients) : [];
  const pairs = pairSavings(recipeId, undefined, 3, selected, persons, diet, avoid);
  const priceDate = recipePriceDate(recipeId, selected, pairs.map((p) => p.recipeId), persons);
  const { feedbackUrl } = siteConfig();
  const nameOf = (id: string) => recipes.find((r) => r.id === id)?.naam ?? id;

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 pb-32 pt-6 md:px-8 lg:max-w-6xl">
      <p className="text-sm">
        <Link className="underline" href={pickHref("/demo/kies", selected, persons, diet, avoid)}>← Terug naar je keuze</Link>
      </p>

      <PriceNotice snapshotDate={priceDate} />

      <div className="space-y-5 lg:grid lg:grid-cols-[420px_1fr] lg:items-start lg:gap-12 lg:space-y-0">
      <header className="space-y-4 lg:sticky lg:top-6">
        <RecipePhoto id={recipe.id} name={recipe.naam} size="large" transitionName="recipe-photo" />
        <h1 className="text-4xl/[1.05] font-bold tracking-tight">{recipe.naam}</h1>
        <p className="flex flex-wrap gap-2 text-xs">
          {recipe.tijd && <span className="rounded bg-sage px-2.5 py-1 text-ink">ca. {recipe.tijd} min</span>}
          {recipe.vegetarisch && <span className="rounded bg-sage px-2.5 py-1 text-olive">vegetarisch</span>}
          <span className="rounded bg-sage px-2.5 py-1 text-ink">voor {persons} {persons === 1 ? "persoon" : "personen"}</span>
        </p>
        {recipe.beschrijving && <p className="text-base/7">{recipe.beschrijving}</p>}
      </header>

      <div className="space-y-5">
      <nav aria-label="Op deze pagina" className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 py-2 backdrop-blur">
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {[
            ["nodig", "Ingrediënten"],
            ...(recipe.stappen && recipe.stappen.length > 0 ? [["stappen", "Stappen"]] : []),
            ["kosten", "Kosten"],
            ...(pairs.length > 0 ? [["past", "Past erbij"]] : []),
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line bg-card px-4 text-sm font-medium"
            >
              {label}
            </a>
          ))}
        </div>
      </nav>

      <section className={`${card} space-y-1`} aria-labelledby="nodig">
        <h2 id="nodig" className="text-lg font-semibold">Dit heb je nodig</h2>
        <ul className="list-disc space-y-0.5 pl-5 text-sm/6">
          {recipeLines(scaleRecipe(recipe, persons), ingredients).map((line, i) => (
            <li key={`${i}:${line}`}>{line}</li>
          ))}
        </ul>
        <p className="text-xs/5 text-soft">Zout, peper en water reken we als basis; die staan niet in de lijst.</p>
      </section>

      {recipe.stappen && recipe.stappen.length > 0 && (
        <section className={`${card} space-y-2`} aria-labelledby="stappen">
          <h2 id="stappen" className="text-lg font-semibold">Aan de slag</h2>
          <p className="rounded-xl bg-sage px-3 py-2 text-sm/6 text-ink">
            De stappen en tijden zijn geschreven voor {DEFAULT_PERSONS} personen. Voor meer of minder personen schalen alleen de
            hoeveelheden mee.
          </p>
          <ol className="space-y-3">
            {recipe.stappen.map((stap, i) => (
              <li key={i} className="flex gap-3 text-base/7">
                <span className="w-6 shrink-0 font-display text-xl font-bold text-terra">
                  {i + 1}
                </span>
                <span>{stap}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={`${card} space-y-2`} aria-labelledby="kosten">
        <h2 id="kosten" className="text-lg font-semibold">Wat kost dit gerecht je?</h2>
        <p className="flex justify-between gap-3 text-sm/6">
          <span>Alleen dit gerecht</span>
          <span className="font-semibold">ca. {formatEuro(alone)}</span>
        </p>
        {extra !== null && (
          <>
            <p className="flex justify-between gap-3 text-sm/6">
              <span>Bovenop je andere keuzes</span>
              <span className="font-semibold">ca. {formatEuro(extra)}</span>
            </p>
            {shared.length > 0 && (
              <p className="rounded-xl bg-sage px-3 py-2 text-sm/6 text-ink">
                Je gebruikt hier ook {listAnd(shared)}, dat koop je dan maar één keer.
              </p>
            )}
          </>
        )}
        <p className="text-xs/5 text-soft">
          Je koopt hele verpakkingen. Wat overblijft is voor later en zit niet in een lagere prijs verwerkt. Prijzen van{" "}
          {formatDateNl(priceDate)}; ze kunnen in de winkel afwijken.
        </p>
      </section>

      {pairs.length > 0 && (
        <section className={`${card} space-y-2`} aria-labelledby="past">
          <h2 id="past" className="text-lg font-semibold">Past goed erbij</h2>
          <p className="text-sm/6 text-soft">
            Deze gerechten delen verpakkingen met dit gerecht. Het voordeel geldt als je die producten nog niet in huis hebt.
          </p>
          <ul className="space-y-1">
            {pairs.map((pair) => (
              <li key={pair.recipeId}>
                <Link
                  href={pickHref(`/demo/recept/${pair.recipeId}`, selected, persons, diet, avoid)}
                  className="flex min-h-11 items-center justify-between gap-3 text-sm/6"
                >
                  <span className="min-w-0">
                    <span className="block underline">{nameOf(pair.recipeId)}</span>
                    <span className="block text-xs/5 text-soft">
                      {listAnd(sharedIngredients(recipe, recipes.filter((r) => r.id === pair.recipeId), ingredients)) || "gedeelde verpakkingen"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs/5 text-soft">
                    scheelt ca. {formatEuro(pair.saving)}
                    <span className="block">naast dit gerecht</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      </div>
      </div>

      <div className="on-bar fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-on-ink shadow-lg">
          <div className="min-w-0">
            <span className="block text-sm font-semibold">
              {inSelection ? "Zit in je keuze" : others.length >= MAX_RECIPES_PER_MENU ? "Je keuze zit vol" : `${others.length} van ${MAX_RECIPES_PER_MENU} gekozen`}
            </span>
            {inSelection ? (
              <Link href={pickHref("/demo/kies", others, persons, diet, avoid)} className="block min-h-6 py-1 text-xs underline opacity-90">Haal uit mijn keuze</Link>
            ) : others.length >= MAX_RECIPES_PER_MENU ? (
              <span className="block text-xs opacity-80">Haal er eerst een gerecht weg</span>
            ) : (
              <span className="block text-xs opacity-80">ca. {formatEuro(extra ?? alone)} extra voor dit gerecht</span>
            )}
          </div>
          {inSelection || others.length >= MAX_RECIPES_PER_MENU ? (
            <Link
              href={pickHref("/demo/kies", inSelection ? selected : others, persons, diet, avoid)}
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-terra px-4 text-sm font-semibold text-on-terra active:bg-terra-dark"
            >
              Naar je keuze
            </Link>
          ) : (
            <Link
              href={pickHref("/demo/kies", [...others, recipeId], persons, diet, avoid)}
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-terra px-4 text-sm font-semibold text-on-terra active:bg-terra-dark"
            >
              Voeg toe
            </Link>
          )}
        </div>
      </div>

      {feedbackUrl && (
        <section className={`${card} space-y-2`}>
          <h2 className="text-lg font-semibold">Mis je iets op deze pagina?</h2>
          <p className="text-sm/6 text-soft">Dit is een experiment. Elke reactie helpt, ook als iets niet klopt.</p>
          <a {...linkAttrs(feedbackUrl, `/demo/recept/${recipeId}`)} className={secondary}>Geef je reactie</a>
        </section>
      )}

      <AllergyNotice feedbackUrl={feedbackUrl} source="/demo/recept" />

      <footer className="space-y-2 pt-4 text-xs/5 text-soft">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(priceDate)}. De foto is door AI gemaakt en laat niet precies
          zien hoe het gerecht wordt. Controleer bij het koken de verpakkingen en de houdbaarheid. Weekmenu is niet verbonden aan
          Albert Heijn.
        </p>
        <p>
          <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </footer>
    </main>
  );
}

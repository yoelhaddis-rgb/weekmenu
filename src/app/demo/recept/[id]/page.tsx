import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { MAX_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { demoContext, recipeLines } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { parsePickedIds } from "@/lib/pick";
import {
  marginalCost,
  pairSavings,
  parseRecipeId,
  pickHref,
  recipeAloneCost,
  sharedIngredients,
} from "@/lib/recipe-detail";
import { siteConfig } from "@/lib/site";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { PriceNotice } from "../../../price-notice";
import { RecipePhoto } from "../../../recipe-photo";

export const dynamic = "force-dynamic";

type Params = { id: string };
type Search = { r?: string | string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const recipes = loadRecipes();
  const id = parseRecipeId((await params).id, recipes.map((r) => r.id));
  const recipe = recipes.find((r) => r.id === id);
  return recipe
    ? { title: recipe.naam, description: recipe.beschrijving }
    : { title: "Recept niet gevonden" };
}

const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-emerald-700 text-white active:bg-emerald-800`;
const secondary = `${button} border border-current/30`;
const card = "rounded-2xl border border-current/15 bg-white/60 p-4 dark:bg-white/5";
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

  const selected = parsePickedIds((await searchParams).r, recipes.map((r) => r.id));
  const inSelection = selected.includes(recipeId);
  const others = selected.filter((id) => id !== recipeId);
  const othersRecipes = recipes.filter((r) => others.includes(r.id));

  const alone = recipeAloneCost(recipeId)!;
  // Zit de keuze vol en hoort dit gerecht er niet bij, dan kun je het niet toevoegen: dan tonen we geen "bovenop" vergelijking.
  const comparable = others.length > 0 && others.length < MAX_RECIPES_PER_MENU;
  const extra = comparable ? marginalCost(recipeId, others)! : null;
  const shared = comparable ? sharedIngredients(recipe, othersRecipes, ingredients) : [];
  const pairs = pairSavings(recipeId, undefined, 3, selected);
  const ctx = demoContext();
  const { feedbackUrl } = siteConfig();
  const nameOf = (id: string) => recipes.find((r) => r.id === id)?.naam ?? id;

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-28 pt-6">
      <p className="text-sm">
        <Link className="underline" href={pickHref("/demo/kies", selected)}>← Terug naar je keuze</Link>
      </p>

      <PriceNotice snapshotDate={ctx.snapshotDate} />

      <header className="space-y-3">
        <RecipePhoto id={recipe.id} name={recipe.naam} size="large" />
        <h1 className="text-2xl font-semibold">{recipe.naam}</h1>
        <p className="flex flex-wrap gap-2 text-xs">
          {recipe.tijd && <span className="rounded-lg bg-current/10 px-2.5 py-1">ca. {recipe.tijd} min</span>}
          {recipe.vegetarisch && <span className="rounded-lg bg-current/10 px-2.5 py-1">vegetarisch</span>}
          <span className="rounded-lg bg-current/10 px-2.5 py-1">voor 2 personen</span>
        </p>
        {recipe.beschrijving && <p className="text-base/7">{recipe.beschrijving}</p>}
      </header>

      <section className={`${card} space-y-1`} aria-labelledby="nodig">
        <h2 id="nodig" className="text-lg font-semibold">Dit heb je nodig</h2>
        <ul className="list-disc space-y-0.5 pl-5 text-sm/6">
          {recipeLines(recipe, ingredients).map((line, i) => (
            <li key={`${i}:${line}`}>{line}</li>
          ))}
        </ul>
        <p className="text-xs/5 opacity-70">Zout, peper en water reken we als basis; die staan niet in de lijst.</p>
      </section>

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
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm/6 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
                Je gebruikt hier ook {listAnd(shared)}, dat koop je dan maar één keer.
              </p>
            )}
          </>
        )}
        <p className="text-xs/5 opacity-70">
          Je koopt hele verpakkingen, dus een deel blijft over. Prijzen van {formatDateNl(ctx.snapshotDate)}, ze kunnen in de
          winkel afwijken.
        </p>
      </section>

      {recipe.stappen && recipe.stappen.length > 0 && (
        <section className={`${card} space-y-2`} aria-labelledby="stappen">
          <h2 id="stappen" className="text-lg font-semibold">Aan de slag</h2>
          <ol className="space-y-3">
            {recipe.stappen.map((stap, i) => (
              <li key={i} className="flex gap-3 text-sm/6">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-900">
                  {i + 1}
                </span>
                <span>{stap}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {pairs.length > 0 && (
        <section className={`${card} space-y-2`} aria-labelledby="past">
          <h2 id="past" className="text-lg font-semibold">Past goed erbij</h2>
          <p className="text-sm/6 opacity-80">
            Deze gerechten delen verpakkingen met dit gerecht. Het voordeel geldt als je die producten nog niet in huis hebt.
          </p>
          <ul className="space-y-1">
            {pairs.map((pair) => (
              <li key={pair.recipeId}>
                <Link
                  href={pickHref(`/demo/recept/${pair.recipeId}`, selected)}
                  className="flex min-h-11 items-center justify-between gap-3 text-sm/6"
                >
                  <span className="min-w-0">
                    <span className="block underline">{nameOf(pair.recipeId)}</span>
                    <span className="block text-xs/5 opacity-70">
                      {listAnd(sharedIngredients(recipe, recipes.filter((r) => r.id === pair.recipeId), ingredients)) || "gedeelde verpakkingen"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs/5 opacity-70">
                    scheelt ca. {formatEuro(pair.saving)}
                    <span className="block">naast dit gerecht</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sticky bottom-3 space-y-2">
        {inSelection ? (
          <>
            <Link href={pickHref("/demo/kies", selected)} className={primary}>Terug naar je keuze</Link>
            <Link href={pickHref("/demo/kies", others)} className={`${secondary} bg-white dark:bg-neutral-900`}>
              Haal uit mijn keuze
            </Link>
          </>
        ) : others.length >= MAX_RECIPES_PER_MENU ? (
          <>
            <p className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-900">
              Je keuze zit vol ({MAX_RECIPES_PER_MENU} gerechten). Haal er eerst een weg als je dit gerecht wilt.
            </p>
            <Link href={pickHref("/demo/kies", others)} className={primary}>Terug naar je keuze</Link>
          </>
        ) : (
          <Link href={pickHref("/demo/kies", [...others, recipeId])} className={primary}>Voeg toe aan mijn keuze</Link>
        )}
      </div>

      {feedbackUrl && (
        <section className={`${card} space-y-2`}>
          <h2 className="text-lg font-semibold">Mis je iets op deze pagina?</h2>
          <p className="text-sm/6 opacity-80">Dit is een experiment. Elke reactie helpt, ook als iets niet klopt.</p>
          <a href={feedbackUrl} className={secondary} rel="noopener noreferrer" target="_blank">Geef je reactie</a>
        </section>
      )}

      <footer className="space-y-2 pt-4 text-xs/5 opacity-70">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(ctx.snapshotDate)}. De foto is door AI gemaakt en laat niet precies
          zien hoe het gerecht wordt. Controleer bij het koken de verpakkingen en de houdbaarheid. Weekmenu is niet verbonden aan
          Albert Heijn of HelloFresh.
        </p>
        <p>
          <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </footer>
    </main>
  );
}

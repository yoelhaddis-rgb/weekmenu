import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loadRecipes } from "@/lib/data";
import { parseAvoided } from "@/lib/avoid";
import { loadIngredients } from "@/lib/data";
import { parseDiet } from "@/lib/diet";
import { formatEuro } from "@/lib/format";
import { parsePersons } from "@/lib/persons";
import { parsePickedIds } from "@/lib/pick";
import { parseRecipeId, pickHref } from "@/lib/recipe-detail";
import { pickKitchen, replaceAt, swapHref, swapOptions } from "@/lib/swap";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { PriceNotice } from "../../price-notice";
import { RecipePhoto } from "../../recipe-photo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Gerecht wisselen",
  description: "Wissel één gerecht uit je menu en zie meteen wat het scheelt in je mandje.",
};

type Search = { r?: string | string[]; v?: string | string[]; k?: string | string[]; dieet?: string | string[]; niet?: string | string[]; p?: string | string[] };

const card = "rounded-2xl border border-line bg-card p-4";
const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const chip = "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 text-sm font-semibold";

/** "+ € 1,20 duurder", "− € 0,80 goedkoper" of "zelfde prijs"; het teken staat in de tekst, niet alleen in de kleur. */
function deltaLabel(delta: number): { text: string; spoken: string; tone: string } {
  if (delta > 0) return { text: `+ ${formatEuro(delta)}`, spoken: `${formatEuro(delta)} duurder`, tone: "bg-mustard text-on-mustard" };
  if (delta < 0) return { text: `− ${formatEuro(-delta)}`, spoken: `${formatEuro(-delta)} goedkoper`, tone: "bg-sage text-olive" };
  return { text: "± € 0,00", spoken: "zelfde prijs", tone: "bg-sage text-ink" };
}

export default async function SwapPage({ searchParams }: { searchParams: Promise<Search> }) {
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
  const recipeIds = recipes.map((r) => r.id);
  const query = await searchParams;
  const persons = parsePersons(query.p);
  const diet = parseDiet(query.dieet);
  const avoid = parseAvoided(query.niet, Object.keys(loadIngredients()));
  const picked = parsePickedIds(query.r, recipeIds);
  const replaceId = parseRecipeId(query.v, picked);
  const result = replaceId ? swapOptions(picked, replaceId, undefined, persons, diet, avoid) : null;
  // Geen geldig gerecht om te wisselen: terug naar het mandje (of het keuzescherm bij te weinig gerechten).
  if (!replaceId || !result) redirect(pickHref(picked.length >= 2 ? "/demo/mandje" : "/demo/kies", picked, persons, diet, avoid));

  const nameOf = (id: string) => recipes.find((r) => r.id === id)?.naam ?? id;
  const kitchenOf = (id: string) => recipes.find((r) => r.id === id)?.keuken ?? "";
  const kitchens = [...new Set(result.options.map((o) => kitchenOf(o.recipeId)))].sort();
  const kitchen = pickKitchen(query.k, kitchens);
  const shown = kitchen ? result.options.filter((o) => kitchenOf(o.recipeId) === kitchen) : result.options;
  const swapped = (id: string) => replaceAt(picked, replaceId, id);

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-16 pt-6">
      <p className="text-sm">
        <Link className="underline" href={pickHref("/demo/mandje", picked, persons, diet, avoid)}>← Terug naar je mandje</Link>
      </p>

      <PriceNotice snapshotDate={result.priceDate} />

      <header className="space-y-3">
        <h1 className="text-3xl font-semibold leading-tight">Wissel een gerecht</h1>
        <div className={`${card} flex items-center gap-3`}>
          <RecipePhoto id={replaceId} name={nameOf(replaceId)} size="thumb" decorative />
          <div>
            <p className="text-xs text-soft">Je vervangt</p>
            <p className="font-display text-lg font-medium leading-snug">{nameOf(replaceId)}</p>
            <p className="text-sm text-soft">Je mandje kost nu ca. {formatEuro(result.currentCost)}</p>
          </div>
        </div>
        <p className="text-sm/6 text-soft">
          Achter elk gerecht staat wat het je hele mandje méér of minder kost. Dat is niet de prijs van het gerecht alleen: wat je
          al koopt, tellen we mee.
        </p>
      </header>

      <nav aria-label="Keukens" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <ul className="flex gap-2">
          <li>
            <Link
              href={swapHref(picked, replaceId, persons, { diet, avoid })}
              aria-current={kitchen === undefined ? "true" : undefined}
              className={`${chip} ${kitchen === undefined ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink"}`}
            >
              Alle keukens
            </Link>
          </li>
          {kitchens.map((k) => (
            <li key={k}>
              <Link
                href={swapHref(picked, replaceId, persons, { kitchen: k, diet, avoid })}
                aria-current={kitchen === k ? "true" : undefined}
                className={`${chip} ${kitchen === k ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink"}`}
              >
                {ucfirst(k)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <p className="text-sm text-soft">
        {shown.length} {shown.length === 1 ? "gerecht" : "gerechten"}, het voordeligste eerst
      </p>

      <ul className="space-y-3" aria-label="Alternatieven">
        {shown.map((option) => {
          const delta = deltaLabel(option.delta);
          const detail = pickHref(`/demo/recept/${option.recipeId}`, swapped(option.recipeId), persons, diet, avoid);
          return (
            <li key={option.recipeId} className={`${card} flex items-center gap-3`}>
              <Link href={detail} prefetch={false} tabIndex={-1} aria-hidden="true" className="block w-24 shrink-0 overflow-hidden rounded-xl">
                <RecipePhoto id={option.recipeId} name={nameOf(option.recipeId)} size="card" decorative />
              </Link>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Link href={detail} prefetch={false} className="block font-display text-base font-medium leading-snug underline underline-offset-2">
                  {nameOf(option.recipeId)}
                </Link>
                <p className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-md px-2 py-0.5 font-semibold ${delta.tone}`}>
                    <span aria-hidden="true">{delta.text}</span>
                    <span className="sr-only">{delta.spoken}</span>
                  </span>
                  <span className="text-soft">mandje ca. {formatEuro(option.cost)}</span>
                </p>
                <Link
                  href={pickHref("/demo/mandje", swapped(option.recipeId), persons, diet, avoid)}
                  className="inline-flex min-h-11 items-center rounded-xl bg-terra px-4 text-sm font-semibold text-on-terra active:bg-terra-dark"
                >
                  Kies dit gerecht
                  <span className="sr-only">: {nameOf(option.recipeId)} in plaats van {nameOf(replaceId)}</span>
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

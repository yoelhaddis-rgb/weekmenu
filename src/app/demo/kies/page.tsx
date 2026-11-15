import { exceedsAvoided, parseAvoided } from "@/lib/avoid";
import { allowsRecipe, parseDiet } from "@/lib/diet";
import { loadIngredients } from "@/lib/data";
import { DietFields } from "../diet-fields";
import { AvoidFields, avoidOptions } from "../avoid-fields";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { loadRecipes } from "@/lib/data";
import { formatDateNl } from "@/lib/format";
import { parsePersons } from "@/lib/persons";
import { parsePickedIds, selectionPriceDate } from "@/lib/pick";
import { linkAttrs, siteConfig } from "@/lib/site";
import { AllergyNotice } from "@/app/allergy-notice";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { PriceNotice } from "../../price-notice";
import { Picker } from "./picker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Kies zelf",
  description: "Kies zelf 2 tot 6 gerechten en zie wat je mandje kost, wat je meer betaalt dan de voordeligste mix en wat er overblijft.",
};

const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const secondary = `${button} border border-soft/80 bg-card text-ink`;
const card = "rounded-2xl border border-line bg-card p-4";

export default async function PickPage({ searchParams }: { searchParams: Promise<{ r?: string | string[]; dieet?: string | string[]; niet?: string | string[]; p?: string | string[] }> }) {
  const guard = getGuard();
  if (!guard.admit(clientKeyFrom(await headers())).allowed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-xl font-semibold">Even geduld</h1>
        <p className="text-base/7">Er zijn te veel verzoeken gedaan. Probeer het over een minuutje opnieuw.</p>
      </main>
    );
  }

  const { r, p, dieet, niet } = await searchParams;
  const persons = parsePersons(p);
  const diet = parseDiet(dieet);
  const ingredients = loadIngredients();
  const avoid = parseAvoided(niet, Object.keys(ingredients));
  const allRecipes = loadRecipes();
  const recipes = allRecipes.filter(x => allowsRecipe(x, ingredients, diet, avoid));
  const requested = r === undefined ? [] : Array.isArray(r) ? r : [r];
  const picked = parsePickedIds(r, recipes.map((x) => x.id));
  const filteredOut = new Set(requested.filter((id) => allRecipes.some((x) => x.id === id) && !recipes.some((x) => x.id === id))).size;
  const tooMany = new Set(requested.filter((id) => recipes.some((x) => x.id === id))).size > MAX_RECIPES_PER_MENU;
  const priceDate = selectionPriceDate(picked, persons);
  const { feedbackUrl } = siteConfig();

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-32 pt-6 md:max-w-3xl lg:max-w-5xl">
      <header className="space-y-1">
        <p className="text-sm text-soft">
          <Link className="underline" href="/">Weekmenu</Link> · <Link className="underline" href="/demo">demo</Link> · kies zelf
        </p>
        <h1 className="text-3xl font-semibold leading-tight">Kies je gerechten</h1>
        <p className="text-sm/6 text-soft">
          Kies {MIN_RECIPES_PER_MENU} tot {MAX_RECIPES_PER_MENU} gerechten. Tik op een foto voor het recept, op de
          plus om te kiezen.
        </p>
      </header>

      <PriceNotice snapshotDate={priceDate} />

      {tooMany && (
        <p role="status" className="notice">
          Je koos er meer dan {MAX_RECIPES_PER_MENU}; we gebruikten de eerste {MAX_RECIPES_PER_MENU}.
        </p>
      )}

      {filteredOut > 0 && (
        <p role="status" className="notice">
          {filteredOut} {filteredOut === 1 ? "gerecht past" : "gerechten passen"} niet bij dit filter en {filteredOut === 1 ? "is" : "zijn"} uit je keuze gehaald.
        </p>
      )}
      {exceedsAvoided(niet, Object.keys(ingredients)) && <p role="status" className="notice">Je gaf meer dan 3 ingrediënten op die je niet lust; we gebruikten de eerste 3.</p>}
      {recipes.length < MIN_RECIPES_PER_MENU && <p role="status" className="notice">Te weinig gerechten voor een menu met dit filter{avoid.length > 0 ? " en je lijst met ingrediënten die je niet lust" : ""}. Kies een ander filter of haal een ingrediënt uit je lijst.</p>}
      <Picker
        diet={diet}
        avoid={avoid}
        filterFields={<><DietFields diet={diet} /><AvoidFields avoid={avoid} options={avoidOptions(ingredients)} /></>}
        recipes={recipes.map((x) => ({ id: x.id, naam: x.naam, keuken: x.keuken, vegetarisch: x.vegetarisch, tijd: x.tijd }))}
        initialPicked={picked}
        initialPersons={persons}
      />

      <section className={`${card} space-y-2`}>
        <h2 className="text-lg font-semibold">Wat vind je ervan?</h2>
        <p className="text-sm/6 text-soft">
          Dit is een experiment. Zou je zelf gerechten kiezen of liever dat wij de voordeligste mix zoeken? Welke allergie of eis
          zou je hier willen kunnen invullen?
        </p>
        {feedbackUrl && (
          <a {...linkAttrs(feedbackUrl, "/demo/kies")} className={secondary}>
            Geef je reactie
          </a>
        )}
      </section>

      <AllergyNotice feedbackUrl={feedbackUrl} source="/demo/kies" />

      <footer className="space-y-2 pt-4 text-xs/5 text-soft">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(priceDate)} en kunnen in de winkel of de AH-app afwijken.
          We slaan niets van je op, behalve feedback die je zelf achterlaat. Afbeeldingen zijn door AI gemaakt en laten niet precies zien hoe het gerecht wordt. Weekmenu is niet verbonden aan
          Albert Heijn.
        </p>
        <p>
          <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </footer>
    </main>
  );
}

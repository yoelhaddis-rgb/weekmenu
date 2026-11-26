import { parseAvoided } from "@/lib/avoid";
import { parseDiet } from "@/lib/diet";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loadIngredients, loadRecipes, snapshotInfo } from "@/lib/data";
import { demoPriceDate } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { parsePersons } from "@/lib/persons";
import { leftovers, parsePickedIds, priceOwnPick, SHELF_NOTE } from "@/lib/pick";
import { pickHref } from "@/lib/recipe-detail";
import { linkAttrs, siteConfig } from "@/lib/site";
import { AllergyNotice } from "@/app/allergy-notice";
import { swapHref } from "@/lib/swap";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";
import { PriceNotice } from "../../price-notice";
import { RecipePhoto } from "../../recipe-photo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Jouw mandje",
  description: "Wat je mandje ongeveer kost, wat je meer betaalt dan de voordeligste mix en wat er overblijft.",
};

const AH_PREFIX = "https://www.ah.nl/";
const button = "block w-full rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const secondary = `${button} border border-soft/80 bg-card text-ink`;
const card = "rounded-2xl border border-line bg-card p-4";
const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const SHELF_DOT = { vers: "bg-terra", koelkast: "bg-mustard", droog: "bg-olive" } as const;

export default async function BasketPage({ searchParams }: { searchParams: Promise<{ r?: string | string[]; dieet?: string | string[]; niet?: string | string[]; p?: string | string[] }> }) {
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
  const params = await searchParams;
  const diet = parseDiet(params.dieet);
  const avoid = parseAvoided(params.niet, Object.keys(ingredients));
  const persons = parsePersons(params.p);
  const picked = parsePickedIds(params.r, recipes.map((x) => x.id));
  const result = priceOwnPick(picked, undefined, persons, diet, avoid);
  // Te weinig gerechten gekozen: terug naar het keuzescherm, met de keuze die er is.
  if (!result) redirect(pickHref("/demo/kies", picked, persons, diet, avoid));

  const { pick, cheapest, extra, keukens } = result;
  const priceDate = demoPriceDate([pick, cheapest], { snapshotDate: snapshotInfo().datum });
  const { feedbackUrl } = siteConfig();
  const left = leftovers(pick.basket.lines, ingredients);
  const safeUrl = pick.url !== null && pick.url.startsWith(AH_PREFIX) ? pick.url : null;
  const count = pick.recipeIds.length;
  const nameOf = (id: string) => recipes.find((x) => x.id === id)?.naam ?? id;
  const names = (ids: string[]) => ids.map(nameOf).join(", ");

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 pb-32 pt-6 md:px-8 lg:max-w-6xl">
      <p className="text-sm">
        <Link className="underline" href={pickHref("/demo/kies", picked, persons, diet, avoid)}>← Pas je keuze aan</Link>
      </p>

      <PriceNotice snapshotDate={priceDate} />

      <h1 className="text-4xl/[1.05] font-bold tracking-tight">Jouw mandje</h1>

      <div className="space-y-5 lg:grid lg:grid-cols-[1fr_26rem] lg:items-start lg:gap-12 lg:space-y-0">
      <div className="lg:order-2 lg:sticky lg:top-6">
      <section className="bon space-y-3" aria-label="Wat je mandje kost">
        <p className="font-display text-5xl font-bold leading-none tabular-nums">ca. {formatEuro(pick.cost)}</p>
        <p className="text-sm text-soft">
          {formatEuro(pick.perPortion)} per portie, {count} gerechten voor {persons} {persons === 1 ? "persoon" : "personen"}
        </p>
        {extra > 0 ? (
          <p className="inline-block bg-mustard px-3 py-1 text-sm font-semibold text-on-mustard">
            {formatEuro(extra)} meer dan onze voordeligste mix
          </p>
        ) : (
          <p className="inline-block bg-sage px-3 py-1 text-sm font-semibold text-ink">Net zo voordelig als onze mix</p>
        )}
        <h2 id="lijst" className="border-t border-dashed border-soft/60 pt-3 text-lg font-semibold">Boodschappenlijst</h2>
        <ul className="space-y-1 text-sm/6">
          {pick.shoppingList.map((line) => (
            <li key={`${line.ingredientId}:${line.productId}`} className="flex justify-between gap-3">
              <span>{line.count}× {line.name}</span>
              <span className="shrink-0 tabular-nums">{formatEuro(line.lineCost)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs/5 text-soft">
          Opent Albert Heijn. Je moet daar zelf ingelogd zijn; controleer het mandje en betaal zelf. Wij zien niets van je account.
        </p>
      </section>
      </div>

      <div className="space-y-5 lg:order-1">

      <section className={`${card} space-y-3`} aria-labelledby="gekozen">
        <h2 id="gekozen" className="text-lg font-semibold">Je gekozen gerechten</h2>
        <ul className="space-y-3">
          {pick.recipeIds.map((id) => (
            <li key={id} className="flex items-center justify-between gap-3">
              <Link href={pickHref(`/demo/recept/${id}`, picked, persons, diet, avoid)} className="flex min-w-0 items-center gap-3">
                <RecipePhoto id={id} name={nameOf(id)} size="thumb" decorative />
                <span className="font-display text-base font-medium leading-snug underline">{nameOf(id)}</span>
              </Link>
              <Link
                href={swapHref(pick.recipeIds, id, persons, { diet, avoid })}
                prefetch={false}
                className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-soft/80 px-3 text-sm font-semibold"
              >
                <span aria-hidden="true">Wissel</span>
                <span className="sr-only">Wissel {nameOf(id)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${card} space-y-2`} aria-labelledby="meer">
        <h2 id="meer" className="text-lg font-semibold">Wat betaal je meer?</h2>
        {extra > 0 ? (
          <p className="text-sm/6">
            Zelf kiezen kost ongeveer <strong>{formatEuro(extra)} meer</strong> dan onze voordeligste mix van {count} gerechten (
            {formatEuro(cheapest.cost)}: {names(cheapest.recipeIds)}). Dat is de prijs van je eigen keuze; je kiest ook wat je
            lekker vindt.
          </p>
        ) : (
          <p className="text-sm/6">
            Dit is al zo voordelig als onze voordeligste mix voor {count} gerechten ({formatEuro(cheapest.cost)}).
          </p>
        )}
        <p className="text-xs/5 text-soft">
          Onze mix combineert hoogstens 2 keukens
          {keukens > 2 ? `; jij koos uit ${keukens} keukens, en dat scheelt al snel in de prijs` : ""}. Prijzen van{" "}
          {formatDateNl(priceDate)}.
        </p>
      </section>

      <section className={`${card} space-y-2`} aria-labelledby="over">
        <h2 id="over" className="text-lg font-semibold">Wat blijft er over?</h2>
        {left.length === 0 ? (
          <p className="text-sm/6">Bijna niets: je gebruikt de verpakkingen goed op.</p>
        ) : (
          <>
            <p className="text-sm/6 text-soft">
              Je koopt hele verpakkingen. Dit blijft over en zit niet in een lagere prijs verwerkt:
              {persons === 1 && " voor 1 persoon is dat relatief veel, want verpakkingen zijn gemaakt voor meer porties."}
            </p>
            <ul className="space-y-1 text-sm/6">
              {left.map((item) => (
                <li key={item.ingredientId} className="flex justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${SHELF_DOT[item.houdbaarheid]}`} />
                    {ucfirst(item.tekst)}
                  </span>
                  <span className="shrink-0 text-right text-soft">{SHELF_NOTE[item.houdbaarheid]}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs/5 text-soft">Een indicatie: lees altijd de houdbaarheid op de verpakking.</p>
          </>
        )}
      </section>

      </div>
      </div>

      {feedbackUrl && (
        <section className={`${card} space-y-2`}>
          <h2 className="text-lg font-semibold">Wat vind je ervan?</h2>
          <p className="text-sm/6 text-soft">Dit is een experiment. Elke reactie helpt, ook als iets niet klopt.</p>
          <a {...linkAttrs(feedbackUrl, "/demo/mandje")} className={secondary}>Geef je reactie</a>
        </section>
      )}

      <AllergyNotice feedbackUrl={feedbackUrl} source="/demo/mandje" />

      <footer className="space-y-2 pt-4 text-xs/5 text-soft">
        <p>
          Prijzen zijn een momentopname van {formatDateNl(priceDate)} en kunnen in de winkel of de AH-app afwijken.
          Weekmenu is niet verbonden aan Albert Heijn.
        </p>
        <p>
          <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </footer>

      {!safeUrl && (
        <p role="status" className="notice">
          De link naar je AH-mandje is nu niet beschikbaar. Je kunt de boodschappenlijst hierboven zelf in de AH-app invoeren.
        </p>
      )}

      {safeUrl && (
        <div className="on-bar fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-on-ink shadow-lg">
            <div className="min-w-0">
              <span className="block text-sm font-semibold">Klaar?</span>
              <span className="block text-xs opacity-80">Je betaalt zelf bij AH</span>
            </div>
            <a
              href={safeUrl}
              rel="noopener noreferrer"
              target="_blank"
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-terra px-4 text-sm font-semibold text-on-terra active:bg-terra-dark"
            >
              Vul mijn AH-mandje
            </a>
          </div>
        </div>
      )}
    </main>
  );
}

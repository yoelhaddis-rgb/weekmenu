import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { AllergyNotice } from "@/app/allergy-notice";
import { adviseerMetLezer } from "@/lib/advies/lezer";
import { kiesLezer, kiesUitlegger } from "@/lib/advies/model";
import { voegUitlegToe } from "@/lib/advies/uitleg";
import { RecipePhoto } from "@/app/recipe-photo";
import { MAX_VRAAG } from "@/lib/advies/vraag";
import { loadIngredients, loadRecipes } from "@/lib/data";
import { plainName } from "@/lib/demo";
import { siteConfig } from "@/lib/site";
import { clientKeyFrom } from "@/lib/web/client";
import { getGuard } from "@/lib/web/guard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Receptadvies",
  description: "Zoek een gerecht met wat je in huis hebt, je dieet en een maximumtijd.",
  robots: { index: false },
};

const card = "rounded-2xl border border-line bg-card p-4";
const button = "block min-h-11 w-full rounded-xl px-4 py-3 text-center text-base font-semibold";
const eerste = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const BRON_NAAM = { naam: "naam", keuken: "keuken", ingredienten: "ingrediënten", vegetarisch: "dieet", tijd: "tijd", beschrijving: "beschrijving", recepttekst: "recepttekst", sfeer: "zoekwoorden" } as const;

export default async function AdvicePage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; uitleg?: string | string[] }> }) {
  if (!getGuard().admit(clientKeyFrom(await headers())).allowed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-xl font-semibold">Even geduld</h1>
        <p className="text-base/7">Er zijn te veel verzoeken gedaan. Probeer het over een minuutje opnieuw.</p>
      </main>
    );
  }
  const query = await searchParams;
  const q = eerste(query.q);
  const recipes = loadRecipes();
  const ingredients = loadIngredients();
  const lezer = kiesLezer();
  const gelezen = q.trim() ? await adviseerMetLezer(q, recipes, ingredients, lezer) : null;
  const advies = gelezen?.advies ?? null;
  const model = kiesUitlegger();
  const wilAi = eerste(query.uitleg) === "ai";
  const resultaat = advies ? await voegUitlegToe(advies, recipes, ingredients, wilAi ? model : null) : null;
  const v = advies?.vraag.soort === "ok" ? advies.vraag : null;
  const eisen = v
    ? [
        ...v.wel.map((g) => `met ${g.label}`),
        ...v.niet.map((id) => `zonder ${plainName(ingredients[id])}`),
        ...(v.dieet !== "alles" ? [v.dieet] : []),
        ...(v.keuken ? [v.keuken] : []),
        ...(v.maxMinuten !== null ? [`hoogstens ${v.maxMinuten} minuten per gerecht`] : []),
      ]
    : [];

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pb-24 pt-8 md:px-8">
      <header className="space-y-2">
        <h1 className="text-4xl/[1.05] font-bold tracking-tight">Wat heb je in huis?</h1>
        <p className="max-w-[38rem] text-base/7 text-soft">Vertel wat je hebt, wat je niet wilt en hoeveel tijd je hebt. Je krijgt alleen gerechten uit onze eigen lijst.</p>
      </header>

      <form action="/demo/advies" className="max-w-[44rem] space-y-2">
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Je vraag</span>
          <input
            name="q"
            defaultValue={q.slice(0, MAX_VRAAG)}
            maxLength={MAX_VRAAG}
            placeholder="ik heb courgette, hoogstens 35 minuten"
            className="min-h-11 w-full rounded-lg border border-line bg-card px-3 placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terra"
          />
        </label>
        <button className={`${button} bg-terra text-on-terra active:bg-terra-dark sm:w-auto sm:px-8`}>Zoek gerechten</button>
        <p className="text-xs/5 text-soft">Vul geen persoonlijke gegevens in: je vraag staat in het webadres{lezer ? " en kan door AI (Claude) worden gelezen" : ""}.</p>
      </form>

      {advies && (
        <section aria-live="polite" className="space-y-3">
          <h2 className="text-2xl font-bold tracking-tight">
            {advies.status === "gevonden" && `${advies.treffers.length} ${advies.treffers.length === 1 ? "gerecht" : "gerechten"} gevonden`}
            {advies.status === "sfeer" && `${advies.treffers.length} ${advies.treffers.length === 1 ? "suggestie" : "suggesties"} op sfeer`}
            {advies.status === "geen-resultaat" && "Geen gerecht past bij al je eisen"}
            {advies.status === "onduidelijk" && "Dit begrijp ik niet zeker genoeg"}
            {advies.status === "niet-ondersteund" && "Hier kan ik niet op zoeken"}
          </h2>
          {advies.vraag.soort !== "ok" && <p className="notice">{advies.vraag.reden}</p>}
          {eisen.length > 0 && <p className="text-sm/6 text-soft">Zo las {gelezen?.lezer === "model" ? "AI" : "de app"} je vraag: {eisen.join(", ")}.{gelezen?.lezer === "model" ? " Klopt dit niet? Schrijf het korter." : ""}</p>}
          {gelezen?.lezer === "mislukt" && <p className="notice">AI kon je vraag nu niet lezen. Probeer het korter, bijvoorbeeld “kip zonder ui, maximaal 30 minuten”.</p>}

          {v && v.sfeer.length > 0 && <p className="notice">We zochten op {[...v.zoek, ...v.sfeer].map((z) => `“${z}”`).join(", ")}. Dat is geen filter: alleen de eisen hierboven zijn gecontroleerd.</p>}
          {v && v.sfeer.length === 0 && v.zoek.length > 0 && <p className="text-sm/6 text-soft">Gezocht op {v.zoek.map((z) => `“${z}”`).join(" en ")} in de recepttekst. Of het gerecht echt zo is, beoordelen we niet.</p>}

          {resultaat && resultaat.items.length > 0 && (
            <>
              {wilAi && resultaat.modelStatus !== "gebruikt" && resultaat.modelStatus !== "deels" && (
                <p className="notice">De AI-uitleg is nu niet beschikbaar of kwam niet door de controle. Je ziet de vaste uitleg; de gerechten blijven hetzelfde.</p>
              )}
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {resultaat.items.map((i) => (
                  <li key={i.id} className="overflow-hidden rounded-xl bg-card">
                    <Link href={i.href} prefetch={false} tabIndex={-1} aria-hidden="true" className="block"><RecipePhoto id={i.id} name={i.naam} size="card" decorative /></Link>
                    <div className="space-y-2 p-4">
                    <h3 className="text-lg/6 font-bold"><Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={i.href}>{i.naam}</Link></h3>
                    <p className="text-sm/6">{i.uitleg}</p>
                    <p className="text-xs/5 text-soft">
                      {i.herkomst === "ai" ? "AI koos de feiten, de app schreef de zin uit het recept" : "Uit de receptgegevens"}. Bron: <Link className="underline" href={i.href}>recept</Link> ({i.bronnen.map((b) => BRON_NAAM[b]).join(", ")})
                    </p>
                    </div>
                  </li>
                ))}
              </ul>
              {model && !wilAi && (
                <Link className={`${button} border border-soft/80 bg-card text-ink sm:inline-block sm:w-auto sm:px-8`} prefetch={false} href={`/demo/advies?q=${encodeURIComponent(q)}&uitleg=ai`}>Laat AI dit toelichten</Link>
              )}
            </>
          )}

          {advies.bijna.length > 0 && (
            <div className={`${card} space-y-2`}>
              <h3 className="font-semibold">Dit past net niet</h3>
              <p className="text-sm/6 text-soft">Deze gerechten missen precies één wens. Je dieet en wat je uitsloot houden we wel aan.</p>
              <ul className="space-y-1 text-sm/6">
                {advies.bijna.map((b) => (
                  <li key={b.id}><Link className="underline" href={`/demo/recept/${b.id}`}>{b.naam}</Link>: {b.mist[0]}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <p className="text-xs/5 text-soft">De gerechten komen uit onze eigen receptenlijst. Tijden zijn voor 2 personen. Prijzen zie je op de receptpagina en in je mandje.</p>
      <AllergyNotice feedbackUrl={siteConfig().feedbackUrl} source="/demo/advies" />
    </main>
  );
}

import Link from "next/link";
import { MAX_VRAAG } from "@/lib/advies/vraag";
import { loadRecipes } from "@/lib/data";
import { demoContext, demoPriceDate, getDemoMenu } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { siteConfig } from "@/lib/site";
import { CountUpEuro } from "./count-up";
import { PriceNotice } from "./price-notice";
import { RecipePhoto } from "./recipe-photo";

export const dynamic = "force-dynamic";

const button = "flex min-h-12 items-center justify-center rounded-lg px-5 text-center text-base font-semibold";
const primary = `${button} bg-terra text-on-terra active:bg-terra-dark`;
const secondary = `${button} border border-soft/80 bg-card text-ink`;

/** Echte gerechten naast de vraag. */
const PLANK = ["mx-burrito-bowl", "it-tomatenrisotto", "in-kip-tikka-masala", "gr-griekse-salade-pita"];
const VOORBEELDEN = ["vegetarisch met kikkererwten", "kip met rijst, hoogstens 35 minuten"];
const STAPPEN: [string, string][] = [
  ["Jij kiest gerechten.", "Uit 56 recepten in 7 keukens, met foto, uitleg en stappen. Voor 1 tot 6 personen."],
  ["Wij rekenen het mandje door.", "We kijken welke recepten een verpakking delen (één pak room, twee gerechten), naar de verpakkingsgroottes en de bonus, en tonen wat je betaalt en wat er overblijft."],
  ["Eén link vult je mandje.", "Een openbare AH-link zet alle producten klaar. Je logt hier niet in en wij zien niets van je account."],
];

export default function Home() {
  const ctx = demoContext();
  const example = getDemoMenu([])?.options[0];
  const priceDate = demoPriceDate(example ? [example] : [], ctx);
  const recipes = loadRecipes();
  const { feedbackUrl, email } = siteConfig();
  const contactHref = feedbackUrl ?? (email ? `mailto:${email}` : null);
  const nameOf = (id: string) => recipes.find((r) => r.id === id)?.naam ?? id;

  return (
    <main>
      <section className="mx-auto grid max-w-6xl gap-8 px-4 pb-10 pt-8 md:grid-cols-[1.05fr_1fr] md:items-center md:gap-12 md:px-8 md:pb-16 md:pt-14">
        <div className="space-y-6">
          <h1 className="text-balance text-[2.6rem]/[1.02] font-bold tracking-tight md:text-6xl/[1]">Wat eten we, en wat maken we op?</h1>
          <p className="max-w-[34rem] text-lg/8">
            Kies een paar gerechten. Wij zoeken het Albert Heijn-mandje waarin de hele verpakkingen zo goed mogelijk opgaan. Je
            betaalt zelf in de AH-app.
          </p>

          <form action="/demo/advies" className="max-w-[34rem] space-y-2">
            <label htmlFor="q" className="block font-semibold">Wat heb je al in huis?</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="q"
                name="q"
                required
                maxLength={MAX_VRAAG}
                placeholder="ik heb courgette, hoogstens 35 minuten"
                className="min-h-12 w-full min-w-0 rounded-lg border border-soft/80 bg-card px-4 text-base placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terra"
              />
              <button className={`${primary} shrink-0`}>Zoek gerechten</button>
            </div>
            <p className="text-sm/6 text-soft">
              Bijvoorbeeld{" "}
              {VOORBEELDEN.map((v, i) => (
                <span key={v}>
                  {i > 0 && " of "}
                  <Link className="underline" prefetch={false} href={`/demo/advies?q=${encodeURIComponent(v)}`}>{v}</Link>
                </span>
              ))}
              . Vul geen persoonlijke gegevens in.
            </p>
          </form>

          <div className="flex max-w-[34rem] flex-col gap-2 sm:flex-row">
            <a href="/demo/kies" className={secondary}>Kies je gerechten</a>
            <a href="/demo" className={secondary}>Laat ons de voordeligste mix zoeken</a>
          </div>
        </div>

        <ul className="grid grid-cols-2 gap-3 md:gap-4" aria-label="Voorbeeldgerechten">
          {PLANK.map((id, i) => (
            <li key={id}>
              <Link href={`/demo/recept/${id}`} prefetch={false} className="group block overflow-hidden rounded-xl bg-card">
                <RecipePhoto id={id} name={nameOf(id)} size="card" priority={i < 2} decorative />
                <span className="block px-3 py-2.5 text-sm/5 font-semibold group-hover:underline">{nameOf(id)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-sage">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1fr_20rem] md:gap-16 md:px-8 md:py-14">
          <div className="space-y-5">
            <h2 className="text-3xl font-bold tracking-tight">Zo werkt het</h2>
            <ol className="max-w-[38rem] space-y-4 text-base/7">
              {STAPPEN.map(([kop, tekst], i) => (
                <li key={kop} className="grid grid-cols-[2rem_1fr]">
                  <span aria-hidden="true" className="font-display text-xl font-bold text-olive">{i + 1}</span>
                  <span><strong>{kop}</strong> {tekst}</span>
                </li>
              ))}
            </ol>
          </div>

          {example && (
            <div className="bon self-start" role="group" aria-label="Voorbeeld van een mandje">
              <p className="text-sm">Voorbeeld voor 2 personen</p>
              <ul className="my-3 space-y-1 border-y border-dashed border-soft/60 py-3 text-sm/6">
                {example.recipeIds.map((id) => <li key={id}>{nameOf(id)}</li>)}
              </ul>
              <p className="font-display text-4xl font-bold tabular-nums">ca. <CountUpEuro value={example.cost} /></p>
              <p className="mt-1 text-sm/6">{formatEuro(example.perPortion)} per portie, zonder bezorging.</p>
              <p className="text-sm/6 text-soft">AH-prijzen van {formatDateNl(priceDate)}.</p>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-6 px-4 py-10 md:px-8 md:py-14">
        <div className="max-w-[44rem]"><PriceNotice snapshotDate={priceDate} /></div>
        <div className="space-y-3">
          <h2 className="text-2xl font-bold tracking-tight">Wat het nog niet is</h2>
          <ul className="max-w-[44rem] list-disc space-y-1.5 pl-5 text-base/7 marker:text-terra">
            <li>Een kleine pilot, alleen Albert Heijn.</li>
            <li>Prijzen zijn een momentopname die ik handmatig vernieuw. Ze kunnen in de winkel afwijken.</li>
            <li>Je koopt hele verpakkingen. Wat overblijft is voor later en zit niet in een lagere prijs verwerkt.</li>
            <li>De stappen en tijden zijn geschreven voor 2 personen. Voor meer of minder personen schalen alleen de hoeveelheden mee.</li>
            <li>De foto&apos;s zijn door AI gemaakt en laten niet precies zien hoe het gerecht wordt.</li>
            <li>Niet verbonden aan Albert Heijn.</li>
          </ul>
        </div>
        {contactHref && (
          <p className="text-base/7">
            Liever elke week een menu in je berichten? <a className="underline" href={contactHref} rel="noopener noreferrer">Doe mee aan de pilot</a>.
          </p>
        )}
        <p className="flex gap-4 text-sm">
          <a className="underline" href="/privacy">Privacy</a>
          <a className="underline" href="/voorwaarden">Voorwaarden</a>
        </p>
      </section>
    </main>
  );
}

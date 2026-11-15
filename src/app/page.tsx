import type { CSSProperties } from "react";
import { loadRecipes } from "@/lib/data";
import { demoContext, demoPriceDate, getDemoMenu } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { siteConfig } from "@/lib/site";
import { CountUpEuro } from "./count-up";
import { PriceNotice } from "./price-notice";
import { RecipePhoto } from "./recipe-photo";
import { Reveal } from "./reveal";

export const dynamic = "force-dynamic";

const button = "block rounded-xl px-5 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-terra text-on-terra active:bg-terra-dark`;
const secondary = `${button} border border-soft/80 bg-card text-ink`;
const card = "rounded-2xl border border-line bg-card p-4";

/** Drie echte gerechten voor de stapel in de hero: links, midden (bovenop), rechts. */
const FAN: { id: string; x: string; r: string; i: number; z: string }[] = [
  { id: "mx-burrito-bowl", x: "-36%", r: "-7deg", i: 1, z: "z-0" },
  { id: "it-tomatenrisotto", x: "0%", r: "0deg", i: 0, z: "z-20" },
  { id: "in-kip-tikka-masala", x: "36%", r: "7deg", i: 2, z: "z-10" },
];

export default function Home() {
  const ctx = demoContext();
  const example = getDemoMenu([])?.options[0];
  const priceDate = demoPriceDate(example ? [example] : [], ctx);
  const recipes = loadRecipes();
  const { feedbackUrl, email } = siteConfig();
  const contactHref = feedbackUrl ?? (email ? `mailto:${email}` : null);

  return (
    <main className="mx-auto max-w-xl space-y-8 px-5 py-6 md:max-w-4xl md:py-12">
      <header className="grid gap-y-4 md:grid-cols-[1.1fr_1fr] md:content-center md:gap-x-10 md:gap-y-6">
        <div className="space-y-3 md:col-start-1 md:row-start-1 md:space-y-4">
          <p className="rise text-sm font-semibold uppercase tracking-wide text-soft" style={{ "--i": 0 } as CSSProperties}>
            Weekmenu · pilot
          </p>
          <h1 className="text-3xl/9 font-semibold md:text-4xl/10">
            <span className="rise block" style={{ "--i": 1 } as CSSProperties}>Een weekmenu</span>{" "}
            <span className="rise block" style={{ "--i": 2 } as CSSProperties}>dat past bij je</span>{" "}
            <span className="rise block" style={{ "--i": 3 } as CSSProperties}>Albert Heijn-mandje</span>
          </h1>
          <p className="rise text-base/7" style={{ "--i": 4 } as CSSProperties}>
            Kies je gerechten, voor 1 tot 6 personen. Wij zoeken het mandje waarin de hele verpakkingen zo goed mogelijk
            opgaan. Eén tik vult je AH-mandje; je betaalt zelf in de AH-app.
          </p>
        </div>
        {/* Op mobiel staat de stapel tussen uitleg en knop, zodat alles boven de vouw past; vaste hoogte, dus geen verschuiving. */}
        <div className="relative mx-auto h-44 w-full max-w-sm md:col-start-2 md:row-span-2 md:row-start-1 md:h-72 md:self-center" aria-label="Voorbeeldgerechten" role="group">
          {FAN.map(({ id, x, r, i, z }) => {
            const recipe = recipes.find((item) => item.id === id);
            if (!recipe) return null;
            return (
              <div
                key={id}
                className={`fan-card ${z} overflow-hidden rounded-2xl border border-line bg-card shadow-md`}
                style={{ "--x": x, "--r": r, "--i": i } as CSSProperties}
              >
                <RecipePhoto id={id} name={recipe.naam} size="card" priority decorative />
                <span className="block truncate px-3 py-2 font-display text-sm font-medium">{recipe.naam}</span>
              </div>
            );
          })}
        </div>
        <div className="space-y-3 md:col-start-1 md:row-start-2 md:space-y-4">
          <div className="rise flex flex-col gap-2 sm:flex-row md:flex-col" style={{ "--i": 5 } as CSSProperties}>
            <a href="/demo/kies" className={primary}>Kies je gerechten</a>
            <a href="/demo" className={secondary}>Laat ons de voordeligste mix zoeken (2 personen)</a>
          </div>
          {contactHref && (
            <p className="rise text-sm text-soft" style={{ "--i": 6 } as CSSProperties}>
              Liever elke week een menu in je berichten? <a className="underline" href={contactHref} rel="noopener noreferrer">Doe mee aan de pilot</a>.
            </p>
          )}
        </div>
      </header>

      <div className="md:max-w-xl">
        <PriceNotice snapshotDate={priceDate} />
      </div>

      {example && (
        <Reveal className="md:max-w-xl">
        <section className={`${card} space-y-1`} aria-label="Voorbeeld">
          <p className="text-sm text-soft">Voorbeeld, AH-prijzen van {formatDateNl(priceDate)}</p>
          <p className="font-display text-3xl font-semibold">
            <CountUpEuro value={example.cost} /> <span className="font-sans text-base font-normal">voor 3 recepten, 2 personen</span>
          </p>
          <p className="text-sm/6 text-soft">{formatEuro(example.perPortion)} per portie, zonder bezorging.</p>
        </section>
        </Reveal>
      )}

      <Reveal className="md:max-w-xl" index={0}>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Hoe het werkt</h2>
        <ol className="list-decimal space-y-2 pl-5 text-base/7">
          <li>
            <strong>Jij kiest gerechten.</strong> Uit 56 recepten in 7 keukens, met foto, uitleg en stappen. Voor 1 tot 6
            personen.
          </li>
          <li>
            <strong>Wij rekenen het mandje door.</strong> We kijken naar welke recepten dezelfde verpakking delen (één pak room,
            twee gerechten), de verpakkingsgroottes en de bonus, en tonen wat je betaalt en wat er overblijft.
          </li>
          <li>
            <strong>Eén link vult je mandje.</strong> Een openbare AH-link zet alle producten in je mandje. Er is geen inlog of
            wachtwoord nodig en wij zien niets van je account.
          </li>
        </ol>
      </section>
      </Reveal>

      <Reveal className="md:max-w-xl">
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Eerlijk over wat het (nog) is</h2>
        <ul className="list-disc space-y-1 pl-5 text-base/7">
          <li>Een kleine pilot, alleen Albert Heijn.</li>
          <li>Prijzen zijn een momentopname die ik handmatig vernieuw. Ze kunnen in de winkel afwijken.</li>
          <li>Je koopt hele verpakkingen. Wat overblijft is voor later en zit niet in een lagere prijs verwerkt.</li>
          <li>De stappen en tijden zijn geschreven voor 2 personen. Voor meer of minder personen schalen alleen de hoeveelheden mee.</li>
          <li>De foto&apos;s zijn door AI gemaakt en laten niet precies zien hoe het gerecht wordt.</li>
          <li>Niet verbonden aan Albert Heijn.</li>
        </ul>
      </section>
      </Reveal>

      <p className="text-sm">
        <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
      </p>
    </main>
  );
}

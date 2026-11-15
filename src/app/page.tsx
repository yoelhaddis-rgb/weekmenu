import { demoContext, demoPriceDate, getDemoMenu } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { siteConfig } from "@/lib/site";
import { PriceNotice } from "./price-notice";

export const dynamic = "force-dynamic";

const button = "block rounded-xl px-5 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-terra text-on-terra active:bg-terra-dark`;
const secondary = `${button} border border-soft/80 bg-card text-ink`;
const card = "rounded-2xl border border-line bg-card p-4";

export default function Home() {
  const ctx = demoContext();
  const example = getDemoMenu([])?.options[0];
  const priceDate = demoPriceDate(example ? [example] : [], ctx);
  const { feedbackUrl, email } = siteConfig();
  const contactHref = feedbackUrl ?? (email ? `mailto:${email}` : null);

  return (
    <main className="mx-auto max-w-xl space-y-8 px-5 py-12">
      <header className="space-y-4">
        <p className="text-sm font-semibold uppercase tracking-wide text-soft">Weekmenu · pilot</p>
        <h1 className="text-4xl/10 font-semibold">Een weekmenu dat past bij je Albert Heijn-mandje</h1>
        <p className="text-base/7">
          Kies je gerechten, voor 1 tot 6 personen. Wij zoeken het mandje waarin de hele verpakkingen zo goed mogelijk
          opgaan. Eén tik vult je AH-mandje; je betaalt zelf in de AH-app.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a href="/demo/kies" className={primary}>Kies je gerechten</a>
          <a href="/demo" className={secondary}>Laat ons de voordeligste mix zoeken (2 personen)</a>
        </div>
        {contactHref && (
          <p className="text-sm text-soft">
            Liever elke week een menu in je berichten? <a className="underline" href={contactHref} rel="noopener noreferrer">Doe mee aan de pilot</a>.
          </p>
        )}
      </header>

      <PriceNotice snapshotDate={priceDate} />

      {example && (
        <section className={`${card} space-y-1`} aria-label="Voorbeeld">
          <p className="text-sm text-soft">Voorbeeld, AH-prijzen van {formatDateNl(priceDate)}</p>
          <p className="font-display text-3xl font-semibold">
            {formatEuro(example.cost)} <span className="font-sans text-base font-normal">voor 3 recepten, 2 personen</span>
          </p>
          <p className="text-sm/6 text-soft">{formatEuro(example.perPortion)} per portie, zonder bezorging.</p>
        </section>
      )}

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

      <p className="text-sm">
        <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
      </p>
    </main>
  );
}

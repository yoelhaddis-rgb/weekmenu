import { demoContext, getDemoMenu } from "@/lib/demo";
import { formatDateNl, formatEuro } from "@/lib/format";
import { siteConfig } from "@/lib/site";
import { PriceNotice } from "./price-notice";

export const dynamic = "force-dynamic";

const button = "block rounded-xl px-5 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-emerald-700 text-white active:bg-emerald-800`;
const secondary = `${button} border border-current/30`;
const card = "rounded-2xl border border-current/15 bg-white/60 p-4 dark:bg-white/5";

export default function Home() {
  const ctx = demoContext();
  const example = getDemoMenu([])?.options[0];
  const savings = example?.savings;
  const { feedbackUrl, email } = siteConfig();
  const contactHref = feedbackUrl ?? (email ? `mailto:${email}` : null);

  return (
    <main className="mx-auto max-w-xl space-y-8 px-5 py-12">
      <header className="space-y-4">
        <p className="text-sm font-semibold uppercase tracking-wide opacity-70">Weekmenu · pilot</p>
        <h1 className="text-3xl/9 font-semibold">Een weekmenu dat past bij je Albert Heijn-mandje</h1>
        <p className="text-base/7">
          Elke week een menu van 3 recepten voor 2 personen (in de demo kies je zelf 2 tot 6), samengesteld zodat je hele verpakkingen uit de supermarkt
          opgebruikt. Eén tik vult je AH-mandje; je betaalt zelf in de AH-app.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a href="/demo" className={primary}>Probeer de demo</a>
          {contactHref && (
            <a href={contactHref} className={secondary} rel="noopener noreferrer">Doe mee aan de pilot</a>
          )}
        </div>
      </header>

      <PriceNotice snapshotDate={ctx.snapshotDate} />

      {example && savings && savings.percentage > 0 && (
        <section className={`${card} space-y-1`} aria-label="Voorbeeld">
          <p className="text-sm opacity-70">Voorbeeldweek, AH-prijzen van {formatDateNl(ctx.snapshotDate)}</p>
          <p className="text-2xl font-semibold">
            {formatEuro(example.cost)} <span className="text-base font-normal">voor 3 recepten, 2 personen</span>
          </p>
          <p className="text-sm/6">
            {formatEuro(savings.basketPerPortion)} per portie, ongeveer {savings.percentage}% onder de{" "}
            {formatEuro(ctx.reference.prijsPerPortie)} per portie van HelloFresh. Beide zonder bezorging; de
            HelloFresh-prijs is gecontroleerd op {formatDateNl(ctx.reference.datum)}.
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Hoe het werkt</h2>
        <ol className="list-decimal space-y-2 pl-5 text-base/7">
          <li>
            <strong>Het algoritme zoekt de voordeligste combinatie.</strong> Het kijkt naar welke recepten dezelfde verpakking
            delen (één pak room, twee gerechten), naar de verpakkingsgroottes, de houdbaarheid en de bonus.
          </li>
          <li>
            <strong>Jij kiest je keuken(s).</strong> Eén keuken of twee, of laat ons de goedkoopste mix zoeken.
          </li>
          <li>
            <strong>Eén link vult je mandje.</strong> Een openbare AH-link zet alle producten in je mandje. Er is geen
            inlog of wachtwoord nodig en wij zien niets van je account.
          </li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Eerlijk over wat het (nog) is</h2>
        <ul className="list-disc space-y-1 pl-5 text-base/7">
          <li>Een kleine pilot, alleen Albert Heijn, voor 2 personen.</li>
          <li>Prijzen zijn een momentopname die ik handmatig vernieuw. Ze kunnen in de winkel afwijken.</li>
          <li>Je koopt hele verpakkingen. Wat overblijft is voor later en zit niet in een lagere prijs verwerkt.</li>
          <li>Er zijn nog geen bereidingsstappen; de recepten zijn bewust eenvoudig.</li>
          <li>Niet verbonden aan Albert Heijn of HelloFresh.</li>
        </ul>
      </section>

      <p className="text-sm">
        <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/voorwaarden">Voorwaarden</a>
      </p>
    </main>
  );
}

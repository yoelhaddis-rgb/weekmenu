import type { Metadata } from "next";
import { siteConfig } from "@/lib/site";

/** Contactgegevens komen uit omgevingsvariabelen: lees ze bij elke aanvraag, niet alleen bij de build. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Voorwaarden" };

export default function Voorwaarden() {
  const { email, feedbackUrl } = siteConfig();
  const contact = email ? (
    <a className="underline" href={`mailto:${email}`}>{email}</a>
  ) : feedbackUrl ? (
    <a className="underline" href={feedbackUrl} rel="noopener noreferrer">het contactformulier</a>
  ) : (
    "[contactgegevens nog in te stellen]"
  );

  return (
    <main className="mx-auto max-w-xl space-y-4 px-5 py-10 text-base/7">
      <h1 className="text-2xl font-semibold">Voorwaarden</h1>
      <ul className="list-disc space-y-2 pl-5">
        <li>Weekmenu is een gratis experiment en kan op elk moment worden aangepast of stopgezet.</li>
        <li>
          Weekmenu is niet verbonden aan Albert Heijn of HelloFresh. Namen zijn van hun eigenaren en worden alleen
          gebruikt om te beschrijven waar het om gaat.
        </li>
        <li>
          Prijzen zijn een momentopname (de datum staat erbij) en kunnen in de winkel of de app afwijken. Controleer je
          mandje in de AH-app voordat je betaalt; bestelling en betaling lopen volledig via Albert Heijn.
        </li>
        <li>
          Prijsvergelijkingen met HelloFresh zijn indicatief: per portie, zonder bezorging, op de datum die erbij staat,
          en gaan uit van gelijke porties. Je koopt hele verpakkingen; wat overblijft zit niet in een lagere prijs verwerkt.
        </li>
        <li>
          Recepten zijn richtlijnen en bevatten geen allergeneninformatie. Let zelf op allergieën, op het etiket van producten
          en op de houdbaarheid.
        </li>
        <li>Je kunt altijd stoppen: laat het weten via {contact} en we sturen je niets meer.</li>
      </ul>
      <p className="text-sm opacity-70">Zie ook de <a className="underline" href="/privacy">privacyverklaring</a>.</p>
    </main>
  );
}

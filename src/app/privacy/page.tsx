import type { Metadata } from "next";
import { siteConfig } from "@/lib/site";

/** Contactgegevens komen uit omgevingsvariabelen: lees ze bij elke aanvraag, niet alleen bij de build. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  const { owner, email, feedbackUrl } = siteConfig();
  const contact = email ? (
    <a className="underline" href={`mailto:${email}`}>{email}</a>
  ) : feedbackUrl ? (
    <a className="underline" href={feedbackUrl} rel="noopener noreferrer">het contactformulier</a>
  ) : (
    "[contactgegevens nog in te stellen]"
  );

  return (
    <main className="mx-auto max-w-xl space-y-4 px-5 py-10 text-base/7">
      {!email && !feedbackUrl && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">
          Contactgegevens ontbreken nog (stel WEEKMENU_CONTACT_EMAIL in).
        </p>
      )}
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p>
        Weekmenu is een klein experiment. Verantwoordelijke: {owner ?? "de maker van deze site"}, bereikbaar via {contact}.
        Deze tekst is geen juridisch advies en nog niet juridisch getoetst.
      </p>

      <h2 className="text-lg font-semibold">De demo</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>De demo vraagt geen naam, e-mailadres of nummer en slaat niets over jou op. Er zijn geen cookies en geen tracking van derden.</li>
        <li>
          Je gekozen keukens staan alleen in het adres van de pagina. Je IP-adres gebruiken we kortstondig in het
          geheugen van de server om misbruik te beperken; het wordt niet bewaard.
        </li>
        <li>
          De hostingpartij kan, zoals gebruikelijk, technische serverlogs bijhouden (zoals IP-adres en tijdstip).
        </li>
        <li>
          Als je op &ldquo;Vul mijn AH-mandje&rdquo; tikt, ga je naar ah.nl. Vanaf dat moment gelden de voorwaarden en het
          privacybeleid van Albert Heijn. Wij hebben geen toegang tot je AH-account en zien je bestelling niet.
        </li>
        <li>
          Als je via het feedbackformulier reageert, verwerkt de aanbieder van dat formulier je antwoord. Vul daar niets in
          wat je niet wilt delen.
        </li>
      </ul>

      <h2 className="text-lg font-semibold">De pilot (alleen op uitnodiging)</h2>
      <p>Als je meedoet aan de pilot bewaren we, met jouw toestemming:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Je naam en je mobiele nummer, om je het wekelijkse WhatsApp-bericht te sturen, en het tijdstip van je toestemming.</li>
        <li>Je menu&apos;s, je keuzes (zoals keukens) en wat je volgens ons nog in huis hebt, zodat we niet dubbel inkopen.</li>
        <li>Of je een menu hebt bevestigd (naar Albert Heijn bent doorgestuurd) en wanneer, en je antwoord op een peiling over wat je maandelijks redelijk zou vinden. Er wordt niets afgeschreven.</li>
      </ul>
      <p>
        Je persoonlijke menulink werkt zonder inloggen en verloopt na een week. Deel hem niet: wie de link heeft, kan je
        menu zien en aanpassen. We bewaren alleen een eenrichtingscode (hash) van de link; de link zelf kan in logs van
        hosting en WhatsApp staan. Berichten gaan via WhatsApp (Meta).
      </p>

      <h2 className="text-lg font-semibold">Wat we niet doen</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>We vragen geen wachtwoorden en loggen niet in bij Albert Heijn.</li>
        <li>We verkopen je gegevens niet en gebruiken ze niet voor reclame van anderen.</li>
      </ul>

      <h2 className="text-lg font-semibold">Stoppen en inzage</h2>
      <p>
        Mail via {contact}: dan sturen we niets meer en verwijderen we je gegevens. Je kunt ook vragen om inzage. We
        bewaren pilotgegevens tot het einde van de pilot, of eerder als je stopt.
      </p>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { parseSource } from "@/lib/feedback";
import { sendFeedback } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Feedback" };

const card = "rounded-2xl border border-line bg-card p-4";
const button = "block w-full min-h-11 rounded-xl px-4 py-3.5 text-center text-base font-semibold";
const primary = `${button} bg-terra text-on-terra active:bg-terra-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terra`;
const secondary = `${button} border border-soft/80 bg-card text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terra`;
const field =
  "w-full min-h-11 rounded-xl border border-soft/80 bg-card px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terra";
const option = "flex min-h-11 items-center gap-3 rounded-xl border border-soft/80 px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-terra";

const ERRORS: Record<string, string> = {
  leeg: "Je hebt nog niets ingevuld. Beantwoord minstens één vraag en verstuur dan opnieuw.",
  ongeldig: "Een van je keuzes snappen we niet. Probeer het opnieuw.",
  "te-vaak": "Je hebt net al een paar keer verstuurd. Probeer het over een kwartiertje opnieuw.",
  fout: "Het opslaan is niet gelukt, dus je reactie is niet aangekomen. Probeer het zo nog eens.",
};

const KEUZES = [
  ["zelf kiezen", "Zelf gerechten kiezen"],
  ["verrassen", "Laten verrassen"],
  ["allebei", "Allebei"],
  ["weet ik niet", "Weet ik niet"],
] as const;
const WEKELIJKS = [
  ["ja", "Ja"],
  ["misschien", "Misschien"],
  ["nee", "Nee"],
] as const;

type Params = { verzonden?: string; fout?: string; bron?: string };

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { verzonden, fout, bron } = await searchParams;
  const available = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());

  if (verzonden === "1") {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold">Bedankt!</h1>
        <p className="text-base/7">Je reactie is opgeslagen. Dit helpt echt om te bepalen wat we hierna doen.</p>
        <Link href="/demo" className={secondary}>Terug naar de demo</Link>
      </main>
    );
  }

  if (!available || fout === "niet-beschikbaar") {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold">Feedback</h1>
        <p className="notice">Het feedbackformulier werkt nog niet. Er is niets verstuurd of opgeslagen. Probeer het later nog eens.</p>
        <Link href="/demo" className={secondary}>Terug naar de demo</Link>
      </main>
    );
  }

  const message = fout ? (ERRORS[fout] ?? ERRORS.fout) : null;

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <p className="text-sm opacity-70">
          <Link className="underline" href="/">Weekmenu</Link> · feedback
        </p>
        <h1 className="text-2xl font-semibold">Wat vind je ervan?</h1>
        <p className="text-sm/6 opacity-80">
          Alle vragen zijn optioneel, maar vul er minstens één in. Het kost een minuutje.
        </p>
      </header>

      {message && (
        <p role="alert" className="notice">
          {message}
        </p>
      )}

      <form action={sendFeedback} className="space-y-4">
        <input type="hidden" name="bron" value={parseSource(bron) ?? ""} />

        <fieldset className={`${card} space-y-2`}>
          <legend className="px-1 text-base font-semibold">Zou je liever zelf gerechten kiezen of laten verrassen?</legend>
          {KEUZES.map(([value, label]) => (
            <label key={value} className={option}>
              <input type="radio" name="keuze" value={value} className="size-5 accent-terra" />
              {label}
            </label>
          ))}
        </fieldset>

        <fieldset className={`${card} space-y-2`}>
          <legend className="px-1 text-base font-semibold">Zou je dit elke week gebruiken?</legend>
          {WEKELIJKS.map(([value, label]) => (
            <label key={value} className={option}>
              <input type="radio" name="wekelijks" value={value} className="size-5 accent-terra" />
              {label}
            </label>
          ))}
        </fieldset>

        <div className={`${card} space-y-2`}>
          <label htmlFor="mist" className="block text-base font-semibold">Wat mist er of wat klopte niet?</label>
          <textarea id="mist" name="mist" rows={4} maxLength={2000} className={field} />
        </div>

        <div className={`${card} space-y-2`}>
          <label htmlFor="allergie" className="block text-base font-semibold">Welke allergie of eis heb je?</label>
          <p id="allergie-uitleg" className="text-sm/6 opacity-80">
            We filteren nog niet op allergieën; we vragen dit om te kijken of dat de moeite waard is.
          </p>
          <textarea id="allergie" name="allergie" rows={2} maxLength={2000} aria-describedby="allergie-uitleg" className={field} />
        </div>

        <div className={`${card} space-y-2`}>
          <label htmlFor="contact" className="block text-base font-semibold">
            Je e-mailadres of telefoonnummer, als je mee wilt doen aan de pilot
          </label>
          <p id="contact-uitleg" className="text-sm/6 opacity-80">
            We gebruiken dit alleen om je over de pilot te benaderen. Laat het leeg als je dat niet wilt.
          </p>
          <input id="contact" name="contact" type="text" maxLength={200} autoComplete="off" aria-describedby="contact-uitleg" className={field} />
        </div>

        {/* Honeypot: voor mensen en schermlezers verborgen; bots vullen het wel in. */}
        <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
          <label htmlFor="website">Laat dit veld leeg</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <button type="submit" className={primary}>Verstuur</button>
      </form>

      <p className="text-xs/5 opacity-70">
        Wat we met je antwoorden doen, lees je in de <Link className="underline" href="/privacy">privacyverklaring</Link>.
      </p>
    </main>
  );
}

/** Feedback van demobezoekers: validatie en opbouw van het record, en een kleine opslag-interface. */

export const MAX_TEXT = 2000;
export const MAX_CONTACT = 200;

export const KEUZES = ["zelf kiezen", "verrassen", "allebei", "weet ik niet"] as const;
export const WEKELIJKS = ["ja", "misschien", "nee"] as const;

export interface FeedbackRecord {
  tijdstip: string;
  /** Pad van de pagina waar de bezoeker vandaan kwam, of null. */
  bron: string | null;
  keuze?: (typeof KEUZES)[number];
  wekelijks?: (typeof WEKELIJKS)[number];
  mist?: string;
  allergie?: string;
  contact?: string;
}

export type BuildResult =
  | { ok: true; record: FeedbackRecord }
  | { ok: false; reason: "leeg" | "ongeldig" | "honeypot" };

type Raw = Record<string, string | undefined>;

const SOURCE = /^\/(demo(\/[a-z0-9-]{1,60}){0,3})?$/;

/** Alleen `/` en paden onder `/demo` zonder query: een bronpagina mag nooit een willekeurige tekst of adres zijn. */
export function parseSource(value: string | undefined): string | null {
  return value !== undefined && SOURCE.test(value) ? value : null;
}

/** Stuurtekens (behalve nieuwe regel), DEL, C1 en bidi-tekens waarmee tekst in de CLI of een viewer misleidend wordt. */
const UNSAFE = /[\u0000-\u0009\u000B-\u001F\u007F\u0080-\u009F\u202A-\u202E\u2066-\u2069]/g;

const text = (value: string | undefined, max: number) => (value ?? "").replace(UNSAFE, "").trim().slice(0, max);

function choice<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined | "ongeldig" {
  const v = (value ?? "").trim();
  if (v === "") return undefined;
  return (allowed as readonly string[]).includes(v) ? (v as T) : "ongeldig";
}

/**
 * Bouwt het record uit de formuliervelden. Alleen bekende velden worden gelezen, dus nooit een IP-adres of
 * user agent. Te lange tekst wordt afgekapt (liever iets bewaren dan een antwoord kwijtraken).
 */
export function buildFeedback(raw: Raw, now: Date): BuildResult {
  if ((raw.hp_x ?? "").trim() !== "") return { ok: false, reason: "honeypot" };

  const keuze = choice(raw.keuze, KEUZES);
  const wekelijks = choice(raw.wekelijks, WEKELIJKS);
  if (keuze === "ongeldig" || wekelijks === "ongeldig") return { ok: false, reason: "ongeldig" };

  const record: FeedbackRecord = { tijdstip: now.toISOString(), bron: parseSource(raw.bron) };
  if (keuze) record.keuze = keuze;
  if (wekelijks) record.wekelijks = wekelijks;
  const mist = text(raw.mist, MAX_TEXT);
  const allergie = text(raw.allergie, MAX_TEXT);
  if (mist) record.mist = mist;
  if (allergie) record.allergie = allergie;

  // Alleen een contactadres is geen feedback: er moet minstens één antwoord zijn.
  if (!keuze && !wekelijks && !mist && !allergie) return { ok: false, reason: "leeg" };

  const contact = text(raw.contact, MAX_CONTACT);
  if (contact) record.contact = contact;
  return { ok: true, record };
}

/** `feedback/<ISO-datum>-<random>.json`; dubbele punten in de datum worden streepjes. */
export function feedbackPathname(now: Date, random: string): string {
  return `feedback/${now.toISOString().replace(/[:.]/g, "-")}-${random}.json`;
}

/** Waar antwoorden heen gaan; in productie een privé Vercel Blob-store, in tests een nep. */
export interface FeedbackStore {
  save(pathname: string, body: string): Promise<void>;
}

export type SubmitResult = { status: "ok" } | { status: "genegeerd" | "leeg" | "ongeldig" | "te-vaak" | "fout" };

export interface SubmitDeps {
  store: FeedbackStore;
  now: () => Date;
  random: () => string;
  /** Telt de aanvraag mee voor de limieten; pas aangeroepen als het formulier geldig is. */
  admit?: () => boolean;
}

/** Valideert en bewaart één antwoord. "genegeerd" is de honeypot: er is niets opgeslagen. */
export async function submitFeedback(raw: Raw, deps: SubmitDeps): Promise<SubmitResult> {
  const built = buildFeedback(raw, deps.now());
  if (!built.ok) return { status: built.reason === "honeypot" ? "genegeerd" : built.reason };
  if (deps.admit && !deps.admit()) return { status: "te-vaak" };
  try {
    await deps.store.save(feedbackPathname(deps.now(), deps.random()), JSON.stringify(built.record, null, 2));
    return { status: "ok" };
  } catch {
    return { status: "fout" };
  }
}

/** Bestanden onder `feedback/` die ouder zijn dan `days` dagen. */
export function olderThan<T extends { pathname: string; uploadedAt: Date }>(blobs: T[], now: Date, days: number): T[] {
  const cutoff = now.getTime() - days * 86_400_000;
  return blobs.filter((b) => b.pathname.startsWith("feedback/") && b.uploadedAt.getTime() <= cutoff);
}

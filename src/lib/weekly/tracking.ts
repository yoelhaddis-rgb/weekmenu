import type { Store } from "../store/types";
import { track } from "./events";
import { resolveMenu } from "./service";

/** De antwoorden op de vraag wat je maandelijks zou willen betalen: "nee" of een bedrag in euro. */
export const WTP_ANSWERS = ["nee", "2.5", "5", "7.5"] as const;

/** Legt vast dat de klant de pagina heeft geopend; eenmaal per menu. */
export async function recordView(store: Store, token: string, today: string): Promise<void> {
  try {
    const resolved = await resolveMenu(store, token, today);
    if (resolved.status !== "ok") return;
    await track(store, resolved.menu.customerId, resolved.menu.id, "pagina_geopend");
  } catch {
    // analytics mag de pagina nooit breken
  }
}

/** Legt het antwoord op de betalingsvraag vast; geen echte betaling. */
export async function answerWillingness(
  store: Store,
  token: string,
  answer: string,
  today: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const resolved = await resolveMenu(store, token, today);
  if (resolved.status !== "ok") return { ok: false, reason: resolved.status };
  if (!(WTP_ANSWERS as readonly string[]).includes(answer)) return { ok: false, reason: "ongeldig antwoord" };
  await track(store, resolved.menu.customerId, resolved.menu.id, "wtp_antwoord", answer);
  return { ok: true };
}

/** Of het bedrag dat wij noemden klopte met wat de klant in AH zag. */
export const PRICE_ANSWERS = ["klopt", "iets-anders", "veel-anders"] as const;

/** Een bedrag in euro met hoogstens 2 decimalen, bijvoorbeeld "18,40"; leeg betekent niet ingevuld. */
function parseAmount(raw: string | undefined): { ok: true; value: string | undefined } | { ok: false } {
  const text = (raw ?? "").trim().replace(",", ".");
  if (text === "") return { ok: true, value: undefined };
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return { ok: false };
  const value = Number(text);
  return value > 0 && value < 1000 ? { ok: true, value: String(value) } : { ok: false };
}

/**
 * Legt vast of het bedrag klopte, met het AH-bedrag als de klant dat invulde. Pas na het bevestigen:
 * dan heeft de klant het mandje in AH gezien. Zo meten we hoe nauwkeurig onze prijzen zijn.
 */
export async function answerPriceAccuracy(
  store: Store,
  token: string,
  answer: string,
  amount: string | undefined,
  today: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const resolved = await resolveMenu(store, token, today);
  if (resolved.status !== "ok") return { ok: false, reason: resolved.status };
  const { menu } = resolved;
  if (menu.confirmedAt === undefined) return { ok: false, reason: "nog niet bevestigd" };
  if (!(PRICE_ANSWERS as readonly string[]).includes(answer)) return { ok: false, reason: "ongeldig antwoord" };
  const parsed = parseAmount(amount);
  if (!parsed.ok) return { ok: false, reason: "ongeldig bedrag" };

  const quoted = menu.options[menu.chosen].cost;
  await track(store, menu.customerId, menu.id, "prijs_antwoord", `${answer}|${parsed.value ?? ""}|${quoted}`);
  return { ok: true };
}

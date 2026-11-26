import data from "../../../data/zoekwoorden.json";
import { woorden } from "./tekst";

/** Het model schreef ondanks de opdracht soms ontkenningen of claims; die zinnen doen nergens aan mee. */
const ONBRUIKBAAR = /\b(geen|zonder|niet|weinig|minder)\b|gezond|allerg|vrij\b|vegan|goedko|voordelig|eiwit|calorie|budget/i;

/** Woorden die een wens omkeren of een reactie beschrijven: nooit als sfeer lezen, ook niet als een zin ze ooit bevat. */
export const AFKEER = ["vermijd", "vermijden", "haat", "hekel", "bah", "walg", "jeuk", "uitslag", "misselijk", "ziek", "beu", "zat", "genoeg", "anders", "liever", "weglaten", "laat", "weg", "slecht", "weinig", "minder", "nooit", "behalve", "uitgezonderd", "krijg", "last", "buikpijn", "reageer", "niks", "niets", "eruit", "af", "buiten", "blijf", "blijft", "overslaan", "klaar", "vies", "tegen", "mijd", "stop", "gestopt"];

/** Woorden die op een lichamelijke reactie wijzen: altijd weigeren, ook als het model het mist. */
export const AFKEER_REACTIE = ["jeuk", "uitslag", "misselijk", "buikpijn", "zwelt", "opzwellen", "opgezwollen", "benauwd", "reactie", "vlekken", "bultjes", "diarree", "zwanger", "baby"];

const perRecept = data.recepten as Record<string, string[]>;
const spreektaal = ((data as { spreektaal?: Record<string, string[]> }).spreektaal ?? {}) as Record<string, string[]>;
const losseWoorden = ((data as { woorden?: Record<string, string[]> }).woorden ?? {}) as Record<string, string[]>;

/** Zoekzinnen per recept (data/zoekwoorden.json, door een model geschreven). Alleen om te zoeken, nooit als feit tonen. */
export function zoekzinnen(id: string): string[] {
  return [...(perRecept[id] ?? []), ...(losseWoorden[id] ?? []), ...(spreektaal[id] ?? [])].filter((z) => !ONBRUIKBAAR.test(z) && !woorden(z).some((w) => AFKEER.includes(w)));
}

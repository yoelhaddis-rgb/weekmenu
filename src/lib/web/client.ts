const MAX_KEY_LENGTH = 64;

/** Sleutel voor aanvragen waarvan het adres niet bekend is. */
export const UNKNOWN_CLIENT = "onbekend";

/** Bepaalt per aanvraag een sleutel voor rate limiting, uit de headers van de proxy. */
export function clientKeyFrom(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || headers.get("x-real-ip")?.trim();
  return candidate ? candidate.slice(0, MAX_KEY_LENGTH) : UNKNOWN_CLIENT;
}

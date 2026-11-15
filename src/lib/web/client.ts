const MAX_KEY_LENGTH = 64;

/** Sleutel voor aanvragen waarvan het adres niet bekend is. */
export const UNKNOWN_CLIENT = "onbekend";

/** Een IPv6-gebruiker heeft een heel /64-blok: zonder deze afronding omzeilt hij de limiet met elk adres uit dat blok. */
function ipv6Prefix(address: string): string {
  const [head, tail] = address.split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  const first = groups.slice(0, 4).map((g) => (parseInt(g || "0", 16) || 0).toString(16));
  return `${first.join(":")}::/64`;
}

/** Bepaalt per aanvraag een sleutel voor rate limiting, uit de headers van de proxy. */
export function clientKeyFrom(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || headers.get("x-real-ip")?.trim();
  if (!candidate) return UNKNOWN_CLIENT;
  // IPv4-mapped (::ffff:1.2.3.4) bevat een punt en blijft zoals het is.
  if (candidate.includes(":") && !candidate.includes(".") && candidate.length <= MAX_KEY_LENGTH) return ipv6Prefix(candidate);
  return candidate.slice(0, MAX_KEY_LENGTH);
}

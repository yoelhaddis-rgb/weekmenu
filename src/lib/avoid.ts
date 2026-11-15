/** Hoeveel ingrediënten een bezoeker kan uitsluiten ("lust ik niet"). */
export const MAX_AVOIDED = 3;

/** De queryparameter; herhaalbaar (`niet=ui&niet=feta`) of komma-gescheiden (`niet=ui,feta`). */
export const AVOID_PARAM = "niet";

function valuesOf(raw: string | string[] | undefined): string[] {
  return (raw === undefined ? [] : Array.isArray(raw) ? raw : [raw]).flatMap((v) => v.split(","));
}

/**
 * Leest de uitgesloten ingrediënten uit de querystring: alleen bekende id's, zonder dubbelen, hoogstens drie, in de
 * volgorde van de aanvraag. De waarde komt van een bezoeker.
 */
export function parseAvoided(raw: string | string[] | undefined, knownIds: string[]): string[] {
  const known = new Set(knownIds);
  const chosen: string[] = [];
  for (const rawValue of valuesOf(raw)) {
    if (chosen.length >= MAX_AVOIDED) break;
    const value = rawValue.trim().toLowerCase();
    if (known.has(value) && !chosen.includes(value)) chosen.push(value);
  }
  return chosen;
}

/** Of de bezoeker meer geldige ingrediënten opgaf dan we toestaan; dan gebruiken we alleen de eerste drie. */
export function exceedsAvoided(raw: string | string[] | undefined, knownIds: string[]): boolean {
  const known = new Set(knownIds);
  return new Set(valuesOf(raw).filter((v) => known.has(v))).size > MAX_AVOIDED;
}

/** De `niet=`-delen voor een link (leeg als er niets is uitgesloten). */
export function avoidParts(avoid: readonly string[]): string[] {
  return avoid.map((id) => `${AVOID_PARAM}=${encodeURIComponent(id)}`);
}

/** Sleutel voor caches: volgorde maakt niet uit. */
export function avoidKey(avoid: readonly string[]): string {
  return [...avoid].sort().join("+");
}

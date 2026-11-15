type Env = Record<string, string | undefined>;

export interface SiteConfig {
  /** Naam van de verantwoordelijke voor de privacyverklaring. */
  owner: string | null;
  email: string | null;
  /** Waar bezoekers feedback achterlaten: een extern formulier (https) of, met opslag-token, het interne pad `/feedback`. */
  feedbackUrl: string | null;
  /** Publiek adres, voor de voorbeeldkaart bij het delen van een link. */
  siteUrl: string | null;
}

const clean = (value: string | undefined) => value?.trim() || null;

function httpsUrl(value: string | undefined): string | null {
  const raw = clean(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.href.replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

/** Simpel op zichtbare tekens: geen spaties, geen `?` of `&` waarmee iemand een mailto-link kan verbouwen. */
const EMAIL = /^[^\s@?&=,;<>"]+@[^\s@?&=,;<>"]+\.[^\s@?&=,;<>"]+$/;

/** Gegevens die de eigenaar zelf instelt (niet in de code), zodat er geen persoonsgegevens in de repository staan. */
export function siteConfig(env: Env = process.env): SiteConfig {
  const email = clean(env.WEEKMENU_CONTACT_EMAIL);
  return {
    owner: clean(env.WEEKMENU_OWNER_NAME),
    email: email && EMAIL.test(email) ? email : null,
    feedbackUrl: httpsUrl(env.WEEKMENU_FEEDBACK_URL) ?? (clean(env.BLOB_READ_WRITE_TOKEN) ? "/feedback" : null),
    siteUrl:
      httpsUrl(env.WEEKMENU_SITE_URL) ??
      (clean(env.VERCEL_PROJECT_PRODUCTION_URL) ? httpsUrl(`https://${clean(env.VERCEL_PROJECT_PRODUCTION_URL)}`) : null),
  };
}

export interface LinkAttrs {
  href: string;
  target?: "_blank";
  rel?: string;
}

/**
 * Attributen voor een link naar `feedbackUrl`: een extern formulier opent in een nieuw tabblad,
 * een intern pad blijft in dezelfde tab. `source` (een demo-pad) gaat alleen mee naar interne paden.
 */
export function linkAttrs(href: string, source?: string): LinkAttrs {
  // `//host` en `/\\host` lijken intern maar sturen de browser naar een andere site.
  if (/^\/(?![\/\\])/.test(href)) return { href: source ? `${href}?bron=${encodeURIComponent(source)}` : href };
  return { href, target: "_blank", rel: "noopener noreferrer" };
}

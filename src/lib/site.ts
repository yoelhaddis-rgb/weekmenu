type Env = Record<string, string | undefined>;

export interface SiteConfig {
  /** Naam van de verantwoordelijke voor de privacyverklaring. */
  owner: string | null;
  email: string | null;
  /** Formulier (bijvoorbeeld Tally of Google Forms) waar bezoekers feedback achterlaten. */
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
    feedbackUrl: httpsUrl(env.WEEKMENU_FEEDBACK_URL),
    siteUrl:
      httpsUrl(env.WEEKMENU_SITE_URL) ??
      (clean(env.VERCEL_PROJECT_PRODUCTION_URL) ? httpsUrl(`https://${clean(env.VERCEL_PROJECT_PRODUCTION_URL)}`) : null),
  };
}

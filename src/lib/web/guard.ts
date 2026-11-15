import { RateLimiter, type RateLimitResult } from "../ratelimit";
import { UNKNOWN_CLIENT } from "./client";

/** Algemeen: aanvragen per adres per minuut. */
const GENERAL_MAX = 60;
const GENERAL_WINDOW_MS = 60_000;
/** Ongeldige of verlopen tokens per adres: een gok-poging kost 1 van deze 10 in 10 minuten. */
const FAILURE_MAX = 10;
const FAILURE_WINDOW_MS = 10 * 60_000;

/** Beschermt de publieke tokenpagina's: een algemene limiet plus een strengere limiet op mislukte tokenpogingen. */
export class RequestGuard {
  constructor(
    private readonly general: RateLimiter,
    private readonly failures: RateLimiter,
  ) {}

  /** Telt de aanvraag mee en zegt of die door mag. */
  admit(key: string): RateLimitResult {
    const general = this.general.check(key);
    const failures = key === UNKNOWN_CLIENT ? { allowed: true, retryAfterSeconds: 0 } : this.failures.peek(key);
    if (general.allowed && failures.allowed) return { allowed: true, retryAfterSeconds: 0 };
    return { allowed: false, retryAfterSeconds: Math.max(general.retryAfterSeconds, failures.retryAfterSeconds) };
  }

  /** Een token bleek ongeldig, verlopen of vervangen. */
  recordFailure(key: string): void {
    // Zonder bekend adres delen alle bezoekers één sleutel; dan zou één aanvaller iedereen blokkeren.
    if (key === UNKNOWN_CLIENT) return;
    this.failures.check(key);
  }
}

/** Eén guard per proces, ook als Next.js de module per route dupliceert. */
export function getGuard(): RequestGuard {
  const holder = globalThis as { __weekmenuGuard?: RequestGuard };
  return (holder.__weekmenuGuard ??= new RequestGuard(
    new RateLimiter(GENERAL_MAX, GENERAL_WINDOW_MS),
    new RateLimiter(FAILURE_MAX, FAILURE_WINDOW_MS),
  ));
}

/** De prijsaanvragen van het keuzescherm (één per tik, na een korte wachttijd) krijgen een eigen, ruimer budget. */
const PRICE_MAX = 120;

export function getPriceLimiter(): RateLimiter {
  const holder = globalThis as { __weekmenuPriceLimiter?: RateLimiter };
  return (holder.__weekmenuPriceLimiter ??= new RateLimiter(PRICE_MAX, GENERAL_WINDOW_MS));
}

/** Feedback versturen: 5 per 10 minuten per adres, en 50 per uur over alle bezoekers samen. */
const FEEDBACK_MAX = 5;
const FEEDBACK_WINDOW_MS = 10 * 60_000;
const FEEDBACK_GLOBAL_MAX = 50;
const FEEDBACK_GLOBAL_WINDOW_MS = 60 * 60_000;
const GLOBAL_KEY = "*";

export class FeedbackLimits {
  constructor(
    private readonly perClient: RateLimiter,
    private readonly global: RateLimiter,
  ) {}

  /** Telt de aanvraag mee en zegt of die door mag; een afgewezen aanvraag kost niets. */
  admit(key: string): boolean {
    // Zonder bekend adres delen alle bezoekers één sleutel; dan zou één aanvaller iedereen blokkeren.
    const own = key !== UNKNOWN_CLIENT;
    if (own && !this.perClient.peek(key).allowed) return false;
    if (!this.global.peek(GLOBAL_KEY).allowed) return false;
    if (own) this.perClient.check(key);
    this.global.check(GLOBAL_KEY);
    return true;
  }
}

export function getFeedbackLimits(): FeedbackLimits {
  const holder = globalThis as { __weekmenuFeedbackLimits?: FeedbackLimits };
  return (holder.__weekmenuFeedbackLimits ??= new FeedbackLimits(
    new RateLimiter(FEEDBACK_MAX, FEEDBACK_WINDOW_MS),
    new RateLimiter(FEEDBACK_GLOBAL_MAX, FEEDBACK_GLOBAL_WINDOW_MS),
  ));
}

export interface RateLimitResult {
  allowed: boolean;
  /** Seconden tot er weer ruimte is; 0 als de aanvraag is toegestaan. */
  retryAfterSeconds: number;
}

/** Schuivend venster per sleutel: maximaal `max` toegestane aanvragen binnen `windowMs`. Binnen één proces. */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    readonly max: number,
    readonly windowMs: number,
    private readonly now: () => number = Date.now,
    readonly maxKeys: number = 10_000,
  ) {}

  /** Aantal sleutels dat nog wordt bijgehouden. */
  get size(): number {
    return this.hits.size;
  }

  /** Kijkt of een sleutel nog ruimte heeft, zonder een aanvraag mee te tellen. */
  peek(key: string): RateLimitResult {
    const now = this.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
    if (recent.length < this.max) return { allowed: true, retryAfterSeconds: 0 };
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000)) };
  }

  check(key: string): RateLimitResult {
    const now = this.now();
    const cutoff = now - this.windowMs;

    for (const [other, times] of this.hits) {
      if (times[times.length - 1] <= cutoff) this.hits.delete(other);
    }

    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000)) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value as string;
      this.hits.delete(oldest);
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

import { DEFAULT_PERSONS } from "./persons";

export interface PriceDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
}

const MAX_WAIT_MS = 5000;
const DEFAULT_WAIT_MS = 1000;

function abortError(): Error {
  const error = new Error("afgebroken");
  error.name = "AbortError";
  return error;
}

/**
 * Vraagt de prijs van de gekozen gerechten aan de server. Bij 429 (te veel aanvragen) wachten we zoveel als Retry-After zegt,
 * hoogstens 5 seconden, en proberen we één keer opnieuw. Geeft null als de server geen prijs kent; gooit bij een fout of
 * als de aanvraag intussen is afgebroken.
 */
export async function requestPrice(ids: string[], signal: AbortSignal | undefined, deps: PriceDeps, persons: number = DEFAULT_PERSONS): Promise<number | null> {
  const parts = ids.map((id) => `r=${encodeURIComponent(id)}`);
  if (persons !== DEFAULT_PERSONS) parts.push(`p=${persons}`);
  const url = `/api/demo/prijs?${parts.join("&")}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await deps.fetch(url, { signal });
    if (response.status === 429 && attempt === 0) {
      const seconds = Number(response.headers.get("retry-after"));
      await deps.sleep(Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, MAX_WAIT_MS) : DEFAULT_WAIT_MS);
      if (signal?.aborted) throw abortError();
      continue;
    }
    if (!response.ok) throw new Error(`prijs ophalen mislukt (${response.status})`);
    const body = (await response.json()) as { cost: number | null };
    if (signal?.aborted) throw abortError();
    return body.cost;
  }
  throw new Error("prijs ophalen mislukt");
}

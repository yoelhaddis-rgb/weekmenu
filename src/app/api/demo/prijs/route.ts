import { loadRecipes } from "../../../../lib/data";
import { parsePickedIds, priceSummary } from "../../../../lib/pick";
import { clientKeyFrom } from "../../../../lib/web/client";
import { getPriceLimiter } from "../../../../lib/web/guard";

/**
 * De prijs van de gekozen gerechten voor de balk onderaan het keuzescherm. Alleen bekende recept-ids tellen mee, hoogstens
 * zes; wat we niet kennen laten we vallen. Zonder keuze komt er count 0 en geen prijs terug.
 */
export async function GET(request: Request) {
  const admitted = getPriceLimiter().check(clientKeyFrom(request.headers));
  if (!admitted.allowed) {
    return Response.json(
      { error: "te veel verzoeken" },
      { status: 429, headers: { "Retry-After": String(admitted.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  }
  const ids = parsePickedIds(new URL(request.url).searchParams.getAll("r"), loadRecipes().map((r) => r.id));
  const summary = priceSummary(ids);
  return Response.json(summary ?? { count: 0, cost: null, perPortion: null }, { headers: { "Cache-Control": "no-store" } });
}

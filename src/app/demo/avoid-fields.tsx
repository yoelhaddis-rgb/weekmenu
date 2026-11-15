import { AVOID_PARAM, MAX_AVOIDED } from "@/lib/avoid";

export interface AvoidOption {
  id: string;
  naam: string;
}

/**
 * "Lust ik niet": tot drie ingrediënten uit onze lijst. Gewone selects, dus het werkt zonder JavaScript; een dichte
 * <details> verstuurt zijn velden ook mee.
 */
export function AvoidFields({ avoid, options }: { avoid: string[]; options: AvoidOption[] }) {
  return (
    <details open={avoid.length > 0} className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold has-[:focus-visible]:ring-2">
        Lust ik niet{avoid.length > 0 ? ` (${avoid.length})` : ""}
      </summary>
      <div className="space-y-2 pb-1">
        <div className="grid gap-2 sm:grid-cols-3">
          {Array.from({ length: MAX_AVOIDED }, (_, i) => (
            <label key={i} className="block">
              <span className="sr-only">Ingrediënt {i + 1} dat je niet lust</span>
              <select
                name={AVOID_PARAM}
                defaultValue={avoid[i] ?? ""}
                className="min-h-11 w-full rounded-lg border border-line bg-card px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terra"
              >
                <option value="">Geen</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>{o.naam}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p className="text-xs/5 text-soft">
          Kies hoogstens {MAX_AVOIDED} ingrediënten; gerechten daarmee laten we weg. Dit is geen allergiefilter: lees altijd de etiketten.
        </p>
      </div>
    </details>
  );
}

/** De keuzelijst, op naam gesorteerd. */
export function avoidOptions(ingredients: Record<string, { naam: string }>): AvoidOption[] {
  return Object.entries(ingredients)
    .map(([id, i]) => ({ id, naam: i.naam }))
    .sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
}

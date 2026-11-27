import type { Diet } from "@/lib/diet";
export function DietFields({ diet }: { diet: Diet }) {
  return <fieldset className="space-y-2"><legend className="text-sm font-semibold">Welke gerechten?</legend>
    <div className="flex flex-wrap gap-2">{([['alles','Alles'],['vegetarisch','Vegetarisch'],['pescotarisch','Pescotarisch']] as const).map(([value,label]) =>
      <label key={value} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-3 text-sm has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:font-semibold has-[:checked]:text-on-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-terra has-[:focus-visible]:ring-offset-2">
        <input type="radio" name="dieet" value={value} defaultChecked={diet===value}/>{label}
      </label>)}</div>
    <details className="text-xs/5 text-soft"><summary className="flex min-h-11 cursor-pointer items-center">Wat is pescotarisch?</summary><p>Pescotarisch: gerechten zonder vlees, met of zonder vis. Afgeleid uit onze ingrediëntenlijst; controleer zelf de etiketten.</p></details>
  </fieldset>;
}

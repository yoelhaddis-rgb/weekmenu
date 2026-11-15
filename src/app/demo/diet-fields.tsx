import type { Diet } from "@/lib/diet";
export function DietFields({ diet }: { diet: Diet }) {
  return <fieldset className="space-y-2"><legend className="font-semibold">Welke gerechten?</legend>
    <div className="flex flex-wrap gap-2">{([['alles','Alles'],['vegetarisch','Vegetarisch'],['pescotarisch','Pescotarisch']] as const).map(([value,label]) =>
      <label key={value} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-3 text-sm">
        <input type="radio" name="dieet" value={value} defaultChecked={diet===value}/>{label}
      </label>)}</div>
    <p className="text-xs/5 text-soft">Pescotarisch: gerechten zonder vlees, met of zonder vis. Afgeleid uit onze ingrediëntenlijst; controleer zelf de etiketten.</p>
  </fieldset>;
}

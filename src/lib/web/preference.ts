import type { CuisinePreference } from "../weekly/types";

const MAX_LENGTH = 40;

/**
 * De keuze van de klant uit het formulier. De knop waarmee het formulier is verstuurd (`mode`) bepaalt wat telt;
 * de keuzelijsten van de andere knoppen worden genegeerd. Onbekende of ontbrekende knop = "verras me".
 */
export function preferenceFrom(formData: FormData): CuisinePreference {
  const pick = (name: string) => String(formData.get(name) ?? "").slice(0, MAX_LENGTH);
  switch (formData.get("mode")) {
    case "een": {
      const one = pick("cuisine");
      return one ? { cuisines: [one] } : { cuisines: [], single: true };
    }
    case "twee":
      return { cuisines: [pick("cuisineA"), pick("cuisineB")] };
    default:
      return { cuisines: [] };
  }
}

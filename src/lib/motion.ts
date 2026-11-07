export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Of we beweging moeten overslaan. Wie verminderde beweging vraagt krijgt de eindstand meteen; zonder venster of
 * matchMedia (server, oude browser) kiezen we ook voor geen beweging.
 */
export function prefersReducedMotion(win: { matchMedia?: (query: string) => { matches: boolean } } | undefined): boolean {
  if (!win || typeof win.matchMedia !== "function") return true;
  return win.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/** Het label van de keuken-chip: "Keuken" zonder keuze, anders "Keuken: Italiaans". */
export function kitchenChipLabel(keuken: string | null): string {
  return keuken === null ? "Keuken" : `Keuken: ${keuken.charAt(0).toUpperCase()}${keuken.slice(1)}`;
}

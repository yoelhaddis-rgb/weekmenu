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

/**
 * Motion-tokens: de enige plek met duur, easing en stagger. Meetdata van echte sites (grail-app: opkomst 500-780 ms, stagger
 * 45-140 ms; hellosol: cubic-bezier(0.22, 1, 0.36, 1); mystack/homeroom: opkomst zonder overshoot). Bewegen mag alleen met
 * transform en opacity. CSS leest ze via motionCssVars() (custom properties op <html>), JavaScript direct.
 */
export const MOTION = {
  /** Zachte uitloop zonder overshoot (hellosol, grail). */
  ease: "cubic-bezier(0.22, 1, 0.36, 1)",
  /** Tekst en secties die rustig oprijzen. */
  riseMs: 640,
  riseDistancePx: 16,
  staggerMs: 100,
  /** De stapel receptkaarten op de startpagina. */
  fanMs: 450,
  fanStaggerMs: 60,
  fanDistancePx: 24,
  fanScale: 0.96,
  /** Kaarten op het keuzescherm die na elkaar infaden; alleen de eerste paar krijgen een vertraging. */
  cardMs: 500,
  cardStaggerMs: 60,
  cardStaggerMax: 8,
  /** Bottom sheet met de gekozen gerechten. */
  sheetMs: 550,
  scrimMs: 300,
  /** Prijzen die oplopen. */
  countMs: 700,
  /** Gedeelde overgang van kaartfoto naar receptfoto. */
  transitionMs: 500,
  /** De nieuwe pagina faadt kort in tijdens de foto-overgang. */
  transitionFadeMs: 150,
  /** GSAP op het keuzescherm (in seconden, want GSAP rekent zo): kaarten die bij filteren verschuiven. */
  flipSec: 0.4,
  /** Kaarten die bij filteren in- of uitfaden, en het keuzepaneel. */
  fadeSec: 0.25,
  fadeScale: 0.96,
  fadeDistancePx: 6,
  /** Vinkje dat verschijnt: schaalt zonder overshoot naar zijn plek. */
  popSec: 0.3,
  popScale: 0.7,
  /** Korte schud van de balk als de keuze vol is: dit is het enige dat heen en weer beweegt. */
  shakeSec: 0.3,
  shakePx: 6,
} as const;

/** Naam waaronder GSAP de easing uit MOTION.ease kent (zie src/lib/gsap-motion.ts). */
export const GSAP_EASE = "mix";

/** De tokens als CSS custom properties, voor op het html-element. */
export function motionCssVars(): Record<string, string> {
  return {
    "--m-ease": MOTION.ease,
    "--m-rise": `${MOTION.riseMs}ms`,
    "--m-rise-y": `${MOTION.riseDistancePx}px`,
    "--m-stagger": `${MOTION.staggerMs}ms`,
    "--m-fan": `${MOTION.fanMs}ms`,
    "--m-fan-stagger": `${MOTION.fanStaggerMs}ms`,
    "--m-fan-y": `${MOTION.fanDistancePx}px`,
    "--m-fan-scale": String(MOTION.fanScale),
    "--m-card": `${MOTION.cardMs}ms`,
    "--m-card-stagger": `${MOTION.cardStaggerMs}ms`,
    "--m-sheet": `${MOTION.sheetMs}ms`,
    "--m-scrim": `${MOTION.scrimMs}ms`,
    "--m-transition": `${MOTION.transitionMs}ms`,
    "--m-fade": `${MOTION.transitionFadeMs}ms`,
  };
}

/** Zachte uitloop (ease-out cubic) voor getallen die oplopen; t loopt van 0 tot 1. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

/** De waarde op moment t (0 tot 1) tussen from en to. */
export function tween(from: number, to: number, t: number): number {
  return from + (to - from) * easeOutCubic(t);
}

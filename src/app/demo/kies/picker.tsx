"use client";

import type { Diet } from "@/lib/diet";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { filterRecipes, kitchenCounts, toggleSelection, visibleIdsChanged } from "@/lib/browse";
import { formatEuro } from "@/lib/format";
import { GSAP_EASE, MOTION, kitchenChipLabel, prefersReducedMotion } from "@/lib/motion";
import "@/lib/gsap-motion";
import { sheetCloseFocusTarget } from "@/lib/route-waiter";
import { MAX_PERSONS, MIN_PERSONS } from "@/lib/persons";
import { requestPrice } from "@/lib/price-client";
import { pickHref } from "@/lib/recipe-detail";
import { RecipePhoto } from "../../recipe-photo";
import { useCountUp } from "../../use-count-up";
import { usePhotoTransition } from "../../use-photo-transition";

gsap.registerPlugin(Flip, useGSAP);

export interface PickerRecipe {
  id: string;
  naam: string;
  keuken: string;
  vegetarisch: boolean;
  tijd?: number;
}

/** `last` is de vorige prijs: die blijft zichtbaar terwijl de nieuwe wordt opgehaald, zodat de balk niet flikkert. */
type Price =
  | { state: "none" }
  | { state: "loading"; last: number | null }
  | { state: "ready"; cost: number }
  | { state: "error" };

const FILTER_KEY = "weekmenu-filter";
const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const chip = "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-200";
const chipOn = "border-terra bg-terra text-on-terra";
const chipOff = "border-line bg-card text-ink";

function Icon({ kind }: { kind: "plus" | "check" | "chevron" }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "plus" ? <path d="M8 3v10M3 8h10" /> : kind === "check" ? <path d="M3 8.5l3.2 3.2L13 4.8" /> : <path d="M4 6.5l4 4 4-4" />}
    </svg>
  );
}

/**
 * Het keuzescherm: een keuken-filter, een raster met foto's, en een balk onderaan met wat je koos en wat het
 * kost. De keuze staat in de URL (replaceState), het filter onthouden we in de sessie. Alle 56 kaarten blijven staan en
 * worden bij het filteren verborgen, zodat GSAP Flip ze soepel kan laten verschuiven; de keuze zelf staat altijd direct
 * vast, ook als een beweging nog loopt of wordt afgebroken.
 */
export function Picker({ recipes, initialPicked, initialPersons, filterFields, diet = "alles", avoid = [] }: { filterFields?: ReactNode; diet?: Diet; avoid?: string[]; recipes: PickerRecipe[]; initialPicked: string[]; initialPersons: number }) {
  const [picked, setPicked] = useState(initialPicked);
  const [persons, setPersons] = useState(initialPersons);
  const [keuken, setKeuken] = useState<string | null>(null);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [price, setPrice] = useState<Price>(initialPicked.length ? { state: "loading", last: null } : { state: "none" });
  const [fullNote, setFullNote] = useState(false);
  const [intro, setIntro] = useState(true);
  const [sheet, setSheet] = useState<"closed" | "open" | "closing">("closed");
  const photoTransition = usePhotoTransition();
  const sheetRef = useRef<HTMLDivElement>(null);
  const barButtonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const kitchenButtonRef = useRef<HTMLButtonElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousPersons = useRef(initialPersons);

  const visible = filterRecipes(recipes, { keuken, vegetarisch: false });
  const visibleIndex = new Map(visible.map((r, i) => [r.id, i]));
  const counts = kitchenCounts(recipes, false);
  const hiddenPicked = picked.filter((id) => !visibleIndex.has(id)).length;

  // Na een filterwissel: laat de kaarten van hun oude plek naar de nieuwe schuiven (de oude stand is in changeFilter vastgelegd).
  const { contextSafe } = useGSAP(
    () => {
      const state = flipState.current;
      flipState.current = null;
      const grid = gridRef.current;
      const releaseHeight = () => {
        if (grid) grid.style.minHeight = "";
      };
      if (!state) return;
      // De voorkeur kan sinds de wissel zijn veranderd: dan alleen de eindstand tonen.
      if (prefersReducedMotion(window)) {
        releaseHeight();
        return;
      }
      Flip.from(state, {
        duration: MOTION.flipSec,
        ease: GSAP_EASE,
        absolute: true,
        onEnter: (els) =>
          gsap.fromTo(els, { opacity: 0, scale: MOTION.fadeScale }, { opacity: 1, scale: 1, duration: MOTION.fadeSec, ease: GSAP_EASE, clearProps: "opacity,transform" }),
        onLeave: (els) => gsap.to(els, { opacity: 0, scale: MOTION.fadeScale, duration: MOTION.fadeSec, ease: GSAP_EASE }),
        onComplete: releaseHeight,
      });
      // Vangnet: de vastgezette hoogte gaat er altijd af, ook als de beweging niets te doen had of is afgebroken.
      gsap.delayedCall(MOTION.flipSec * 2, releaseHeight);
    },
    { scope: rootRef, dependencies: [keuken] },
  );

  // Het keuzepaneel zacht laten verschijnen.
  useGSAP(
    () => {
      if (kitchenOpen && panelRef.current && !prefersReducedMotion(window)) {
        gsap.fromTo(panelRef.current, { opacity: 0, y: -MOTION.fadeDistancePx }, { opacity: 1, y: 0, duration: MOTION.fadeSec, ease: GSAP_EASE, clearProps: "opacity,transform" });
      }
    },
    { scope: rootRef, dependencies: [kitchenOpen] },
  );

  // Het filter terugzetten na een bezoek aan een recept. Na de hydratie en vóór de eerste tekenbeurt, zodat er geen frame met
  // alle kaarten tussendoor flitst.
  useLayoutEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(FILTER_KEY) ?? "null") as { keuken: string | null } | null;
      if (saved && (saved.keuken === null || recipes.some((r) => r.keuken === saved.keuken))) {
        setKeuken(saved.keuken);
      }
    } catch {
      // sessionStorage kan geblokkeerd zijn; zonder werkt alles nog.
    }
  }, [recipes]);

  // Het keuzepaneel sluit met Escape of een tik ernaast.
  useEffect(() => {
    if (!kitchenOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) setKitchenOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setKitchenOpen(false);
        kitchenButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [kitchenOpen]);

  const changeFilter = contextSafe((next: { keuken: string | null }) => {
    if (next.keuken === keuken) return; // niets veranderd
    const grid = gridRef.current;
    flipState.current = null;
    const changes = visibleIdsChanged(
      visible.map((r) => r.id),
      filterRecipes(recipes, { ...next, vegetarisch: false }).map((r) => r.id),
    );
    if (grid && changes) {
      // Sta je lager op de pagina, ga dan eerst terug naar het begin van het raster (direct, vóór we de stand vastleggen).
      const top = grid.getBoundingClientRect().top;
      if (top < 0) window.scrollTo({ top: window.scrollY + top - 72, behavior: "auto" });
      if (!prefersReducedMotion(window)) {
        // Een nog lopende beweging eerst afmaken (de eindstand telt), dan de huidige stand vastleggen; de hoogte houden we
        // vast zodat de pagina niet inzakt terwijl kaarten verdwijnen.
        const cards = gsap.utils.toArray<HTMLElement>("[data-card]", grid);
        Flip.killFlipsOf(cards, true);
        grid.style.minHeight = `${grid.offsetHeight}px`;
        flipState.current = Flip.getState(cards);
      }
    }
    setKeuken(next.keuken);
    try {
      window.sessionStorage.setItem(FILTER_KEY, JSON.stringify(next));
    } catch {
      // zie hierboven
    }
  });

  useEffect(() => {
    window.history.replaceState(null, "", pickHref("/demo/kies", picked, persons, diet, avoid));
    if (picked.length === 0) {
      setPrice({ state: "none" });
      return;
    }
    // De vorige prijs blijft staan tijdens het laden, maar alleen als het aantal personen gelijk is gebleven: anders zou je
    // het oude bedrag met het nieuwe aantal personen zien.
    const samePersons = previousPersons.current === persons;
    previousPersons.current = persons;
    setPrice((current) => ({
      state: "loading",
      last: !samePersons ? null : current.state === "ready" ? current.cost : current.state === "loading" ? current.last : null,
    }));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const cost = await requestPrice(
          picked,
          controller.signal,
          {
            fetch: (input, init) => fetch(input, init),
            sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          },
          persons,
        );
        if (controller.signal.aborted) return;
        setPrice(cost === null ? { state: "error" } : { state: "ready", cost });
      } catch (error) {
        if ((error as Error).name !== "AbortError") setPrice({ state: "error" });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [picked, persons, diet, avoid]);

  useEffect(() => () => void (noteTimer.current && clearTimeout(noteTimer.current)), []);

  // De intro (kaarten die na elkaar infaden) speelt één keer; daarna weer gewone kaarten, zodat filteren niets opnieuw afspeelt.
  useEffect(() => {
    const timer = setTimeout(() => setIntro(false), MOTION.cardMs + MOTION.cardStaggerMs * MOTION.cardStaggerMax + 200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => () => void (closeTimer.current && clearTimeout(closeTimer.current)), []);

  const pickedRef = useRef(picked.length);
  pickedRef.current = picked.length;

  const closeSheet = () => {
    if (sheet !== "open") return;
    setSheet("closing");
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setSheet("closed");
      if (sheetCloseFocusTarget(pickedRef.current) === "bar") barButtonRef.current?.focus();
      else gridRef.current?.querySelector<HTMLElement>("li:not(.hidden) [data-kies]")?.focus();
    }, prefersReducedMotion(window) ? 0 : MOTION.scrimMs);
  };

  useEffect(() => {
    if (sheet === "open") sheetRef.current?.focus();
  }, [sheet]);

  // Is er niets meer gekozen, dan is er ook niets meer om te tonen.
  useEffect(() => {
    if (picked.length === 0 && sheet === "open") closeSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked.length]);

  const onSheetKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      closeSheet();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...(sheetRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === sheetRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const toggle = contextSafe((id: string) => {
    const next = toggleSelection(picked, id);
    setPicked(next.ids);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    setFullNote(next.full);
    if (next.full) noteTimer.current = setTimeout(() => setFullNote(false), 3000);
    if (prefersReducedMotion(window)) return;
    if (next.full && barRef.current) {
      // Eén kort schudden van de balk; een eerder schudden eerst stoppen.
      gsap.killTweensOf(barRef.current);
      gsap.fromTo(barRef.current, { x: 0 }, { keyframes: { x: [-MOTION.shakePx, MOTION.shakePx, -MOTION.shakePx / 2, MOTION.shakePx / 2, 0] }, duration: MOTION.shakeSec, ease: "none", clearProps: "transform" });
    } else if (next.ids.includes(id)) {
      const badge = gridRef.current?.querySelector<HTMLElement>(`[data-pop="${CSS.escape(id)}"]`);
      if (badge) gsap.fromTo(badge, { scale: MOTION.popScale }, { scale: 1, duration: MOTION.popSec, ease: GSAP_EASE, overwrite: true, clearProps: "transform" });
    }
  });

  const targetCost = price.state === "ready" ? price.cost : price.state === "loading" ? price.last : null;
  const shownCost = useCountUp(targetCost);
  const priceText = fullNote
    ? "Vol: haal er eerst een gerecht weg"
    : price.state === "none"
      ? "Tik op de plus om te kiezen"
      : price.state === "error"
        ? "Prijs nu niet beschikbaar"
        : shownCost === null
          ? "Prijs berekenen…"
          : `ca. ${formatEuro(shownCost)} voor ${persons} ${persons === 1 ? "persoon" : "personen"}`;
  const canContinue = picked.length >= MIN_RECIPES_PER_MENU;
  const announce = fullNote ? "Je keuze zit vol" : `${picked.length} van ${MAX_RECIPES_PER_MENU} gekozen`;

  return (
    <div ref={rootRef} className="space-y-4">
      <form id="kies-filters" method="get" className="flex flex-wrap items-end gap-x-3 gap-y-2 rounded-2xl border border-line bg-card p-3">
        {picked.map(id => <input key={id} type="hidden" name="r" value={id} />)}
        <div className="min-w-0 flex-1">{filterFields}</div>
        <button type="submit" className="min-h-11 shrink-0 rounded-xl border border-line px-4 text-sm font-semibold">Pas toe</button>
      </form>
      <noscript>
        <p className="notice">Zonder JavaScript kies je met de plus; de pagina laadt dan opnieuw met je keuze. Pas het aantal personen aan met Pas toe.</p>
      </noscript>

      <div ref={filterRef} className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 py-2 backdrop-blur">
        <div role="group" aria-label="Filters" className="flex items-center gap-2">
          {/* Chip en paneel staan samen in één blok, zodat Tab van de chip meteen naar het paneel gaat en het sluit bij wegtabben. */}
          <div
            className="relative"
            onBlur={(event) => {
              if (kitchenOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) setKitchenOpen(false);
            }}
          >
            <button
              ref={kitchenButtonRef}
              type="button"
              aria-expanded={kitchenOpen}
              aria-controls={kitchenOpen ? "keuken-paneel" : undefined}
              onClick={() => setKitchenOpen(!kitchenOpen)}
              className={`${chip} ${keuken === null ? chipOff : chipOn}`}
            >
              {kitchenChipLabel(keuken)}
              <span className={`transition-transform duration-200 ${kitchenOpen ? "rotate-180" : ""}`}>
                <Icon kind="chevron" />
              </span>
            </button>

            {kitchenOpen && (
              <div
                ref={panelRef}
                id="keuken-paneel"
                role="group"
                aria-label="Kies een keuken"
                className="absolute left-0 top-full z-20 mt-1 flex max-h-[60vh] w-[min(26rem,calc(100vw-2rem))] flex-wrap gap-2 overflow-auto rounded-2xl border border-line bg-card p-3 shadow-lg"
              >
                <button
                  type="button"
                  aria-pressed={keuken === null}
                  onClick={() => {
                    changeFilter({ keuken: null });
                    setKitchenOpen(false);
                    kitchenButtonRef.current?.focus();
                  }}
                  className={`${chip} ${keuken === null ? chipOn : chipOff}`}
                >
                  Alle keukens
                </button>
                {counts.map(({ keuken: k, count }) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={keuken === k}
                    disabled={count === 0 && keuken !== k}
                    onClick={() => {
                      changeFilter({ keuken: k });
                      setKitchenOpen(false);
                      kitchenButtonRef.current?.focus();
                    }}
                    className={`${chip} ${keuken === k ? chipOn : chipOff} disabled:cursor-not-allowed disabled:text-soft`}
                  >
                    {ucfirst(k)} <span className="text-xs">{count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="relative ml-auto inline-flex items-center gap-2 text-sm">
            <label htmlFor="aantal-personen" className="text-soft">
              Personen
            </label>
            <span className="relative inline-flex">
              <select
                id="aantal-personen"
                name="p"
                form="kies-filters"
                value={persons}
                onChange={(event) => setPersons(Number(event.target.value))}
                className="min-h-11 cursor-pointer appearance-none rounded-full border border-line bg-card py-0 pl-4 pr-9 text-sm font-medium text-ink"
              >
                {Array.from({ length: MAX_PERSONS - MIN_PERSONS + 1 }, (_, i) => MIN_PERSONS + i).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink">
                <Icon kind="chevron" />
              </span>
            </span>
          </span>
        </div>
      </div>

      {visible.length === 0 && (
        <p className="rounded-2xl border border-line bg-card p-4 text-sm/6">
          Geen gerechten met dit filter.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              changeFilter({ keuken: null });
              kitchenButtonRef.current?.focus();
            }}
          >
            Wis de filters
          </button>
        </p>
      )}

      <p role="status" aria-live="polite" className="text-xs tabular-nums text-soft">
        {visible.length} gerechten
      </p>

      <ul ref={gridRef} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {recipes.map((recipe) => {
          const selected = picked.includes(recipe.id);
          const shown = visibleIndex.has(recipe.id);
          const position = visibleIndex.get(recipe.id) ?? 99;
          const staggerIndex = Math.min(position, MOTION.cardStaggerMax);
          return (
            <li
              key={recipe.id}
              data-card
              style={{ "--i": staggerIndex } as CSSProperties}
              className={`relative overflow-hidden rounded-2xl border bg-card transition-shadow duration-200 ${shown ? "" : "hidden"} ${intro && position < 12 ? "card-in" : ""} ${
                selected ? "border-terra ring-2 ring-terra" : "border-line"
              }`}
            >
              <Link href={pickHref(`/demo/recept/${recipe.id}`, picked, persons, diet, avoid)} prefetch={false} className="block" onClick={(event) => photoTransition(event, pickHref(`/demo/recept/${recipe.id}`, picked, persons, diet, avoid))}>
                <RecipePhoto id={recipe.id} name={recipe.naam} size="card" priority={(visibleIndex.get(recipe.id) ?? 99) < 4} decorative />
                <span className="block px-3 pb-3 pt-2">
                  <span className="block font-display text-[15px] font-medium leading-snug">{recipe.naam}</span>
                  <span className="mt-0.5 block text-xs text-soft">
                    {recipe.tijd ? `ca. ${recipe.tijd} min` : ""}
                    {recipe.tijd && recipe.vegetarisch ? " · " : ""}
                    {recipe.vegetarisch && <span className="text-olive">vegetarisch</span>}
                  </span>
                </span>
              </Link>
              {/* Zonder JavaScript een gewone link naar dezelfde pagina met de nieuwe keuze; met JavaScript een snelle knop. */}
              <a
                href={pickHref("/demo/kies", toggleSelection(picked, recipe.id).ids, persons, diet, avoid)}
                data-kies=""
                aria-label={selected ? `Haal ${recipe.naam} uit je keuze` : `Kies ${recipe.naam}`}
                onClick={(event) => {
                  event.preventDefault();
                  toggle(recipe.id);
                }}
                className="absolute right-0 top-0 flex size-12 items-center justify-center"
              >
                <span
                  data-pop={recipe.id}
                  className={`flex size-8 items-center justify-center rounded-full shadow-md ring-1 ring-line transition-colors duration-200 ${
                    selected ? "bg-terra text-on-terra" : "bg-card text-ink"
                  }`}
                >
                  <Icon kind={selected ? "check" : "plus"} />
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      <span className="sr-only" role="status" aria-live="polite">
        {announce}
      </span>

      {sheet !== "closed" && (
        <div className="fixed inset-0 z-30">
          <div aria-hidden="true" onClick={closeSheet} className={`absolute inset-0 bg-ink/50 ${sheet === "open" ? "scrim-open" : "scrim-close"}`} />
          <div
            ref={sheetRef}
            id="mandje-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mandje-sheet-titel"
            tabIndex={-1}
            onKeyDown={onSheetKeyDown}
            className={`absolute inset-x-0 bottom-0 mx-auto max-h-[80vh] max-w-xl space-y-3 overflow-auto overscroll-contain rounded-t-3xl border border-b-0 border-line bg-card p-4 pb-6 text-ink shadow-xl outline-none ${
              sheet === "open" ? "sheet-open" : "sheet-close"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="mandje-sheet-titel" className="text-lg font-semibold">
                {picked.length} van {MAX_RECIPES_PER_MENU} gekozen
              </h2>
              <button type="button" onClick={closeSheet} className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold">
                Sluiten
              </button>
            </div>
            <ul className="divide-y divide-line">
              {picked.map((id) => {
                const recipe = recipes.find((r) => r.id === id);
                if (!recipe) return null;
                return (
                  <li key={id} className="flex items-center justify-between gap-3">
                    <Link href={pickHref(`/demo/recept/${id}`, picked, persons, diet, avoid)} prefetch={false} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center py-1">
                      <span className="truncate font-display text-[15px] font-medium">{recipe.naam}</span>
                      {recipe.tijd ? <span className="text-xs text-soft">ca. {recipe.tijd} min</span> : null}
                    </Link>
                    <button
                      type="button"
                      aria-label={`Haal ${recipe.naam} uit je keuze`}
                      onClick={() => toggle(id)}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line"
                    >
                      <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M4 4l8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
              <span className="text-sm text-soft">{persons} {persons === 1 ? "persoon" : "personen"}</span>
              <span className="font-display text-2xl font-semibold tabular-nums">
                {shownCost === null ? (price.state === "error" ? "Prijs niet beschikbaar" : "Prijs berekenen…") : `ca. ${formatEuro(shownCost)}`}
              </span>
            </p>
            {canContinue ? (
              <Link
                href={pickHref("/demo/mandje", picked, persons, diet, avoid)}
                prefetch={false}
                className="flex min-h-12 items-center justify-center rounded-xl bg-terra px-4 text-base font-semibold text-on-terra active:bg-terra-dark"
              >
                Bekijk mandje
              </Link>
            ) : (
              <p className="text-center text-sm text-soft">Kies er nog {MIN_RECIPES_PER_MENU - picked.length} voor je mandje.</p>
            )}
          </div>
        </div>
      )}

      <div className="on-bar fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
        <div
          ref={barRef}
          className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-on-ink shadow-lg md:max-w-3xl lg:max-w-6xl"
        >
          <button
            ref={barButtonRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={sheet === "open"}
            aria-controls={sheet !== "closed" ? "mandje-sheet" : undefined}
            disabled={picked.length === 0}
            onClick={() => setSheet("open")}
            className="-m-1 min-h-11 min-w-0 flex-1 rounded-lg p-1 text-left disabled:cursor-default"
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {picked.length} van {MAX_RECIPES_PER_MENU} gekozen
              {picked.length > 0 && (
                <span className="opacity-80">
                  <span className="block -rotate-180">
                    <Icon kind="chevron" />
                  </span>
                </span>
              )}
            </span>
            <span className="block truncate text-xs tabular-nums opacity-80">
              {hiddenPicked > 0 && !fullNote && price.state !== "none" && shownCost !== null
                ? `ca. ${formatEuro(shownCost)} · ${hiddenPicked} buiten filter`
                : priceText}
            </span>
          </button>
          {canContinue ? (
            <Link
              href={pickHref("/demo/mandje", picked, persons, diet, avoid)}
              prefetch={false}
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-terra px-4 text-sm font-semibold text-on-terra active:bg-terra-dark"
            >
              Bekijk mandje
            </Link>
          ) : (
            <span className="shrink-0 text-right text-xs opacity-80">Kies er nog {MIN_RECIPES_PER_MENU - picked.length}</span>
          )}
        </div>
      </div>
    </div>
  );
}

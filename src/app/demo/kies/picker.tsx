"use client";

import type { Diet } from "@/lib/diet";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { filterRecipes, kitchenCounts, toggleSelection, visibleIdsChanged } from "@/lib/browse";
import { formatEuro } from "@/lib/format";
import { kitchenChipLabel, prefersReducedMotion } from "@/lib/motion";
import { MAX_PERSONS, MIN_PERSONS } from "@/lib/persons";
import { requestPrice } from "@/lib/price-client";
import { pickHref } from "@/lib/recipe-detail";
import { RecipePhoto } from "../../recipe-photo";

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
 * Het keuzescherm: een keuken- en vegetarisch-filter, een raster met foto's, en een balk onderaan met wat je koos en wat het
 * kost. De keuze staat in de URL (replaceState), het filter onthouden we in de sessie. Alle 56 kaarten blijven staan en
 * worden bij het filteren verborgen, zodat GSAP Flip ze soepel kan laten verschuiven; de keuze zelf staat altijd direct
 * vast, ook als een beweging nog loopt of wordt afgebroken.
 */
export function Picker({ recipes, initialPicked, initialPersons, filterFields, diet = "alles" }: { filterFields?: ReactNode; diet?: Diet; recipes: PickerRecipe[]; initialPicked: string[]; initialPersons: number }) {
  const [picked, setPicked] = useState(initialPicked);
  const [persons, setPersons] = useState(initialPersons);
  const [keuken, setKeuken] = useState<string | null>(null);
  const [vegetarisch, setVegetarisch] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [price, setPrice] = useState<Price>(initialPicked.length ? { state: "loading", last: null } : { state: "none" });
  const [fullNote, setFullNote] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const kitchenButtonRef = useRef<HTMLButtonElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousPersons = useRef(initialPersons);

  const visible = filterRecipes(recipes, { keuken, vegetarisch });
  const visibleIndex = new Map(visible.map((r, i) => [r.id, i]));
  const counts = kitchenCounts(recipes, vegetarisch);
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
        duration: 0.35,
        ease: "power2.out",
        absolute: true,
        onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.3, ease: "power2.out", clearProps: "opacity,transform" }),
        onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.96, duration: 0.2, ease: "power2.in" }),
        onComplete: releaseHeight,
      });
      // Vangnet: de vastgezette hoogte gaat er altijd af, ook als de beweging niets te doen had of is afgebroken.
      gsap.delayedCall(0.8, releaseHeight);
    },
    { scope: rootRef, dependencies: [keuken, vegetarisch] },
  );

  // Het keuzepaneel zacht laten verschijnen.
  useGSAP(
    () => {
      if (kitchenOpen && panelRef.current && !prefersReducedMotion(window)) {
        gsap.fromTo(panelRef.current, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.18, ease: "power2.out", clearProps: "opacity,transform" });
      }
    },
    { scope: rootRef, dependencies: [kitchenOpen] },
  );

  // Het filter terugzetten na een bezoek aan een recept. Na de hydratie en vóór de eerste tekenbeurt, zodat er geen frame met
  // alle kaarten tussendoor flitst.
  useLayoutEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(FILTER_KEY) ?? "null") as { keuken: string | null; vegetarisch: boolean } | null;
      if (saved && (saved.keuken === null || recipes.some((r) => r.keuken === saved.keuken))) {
        setKeuken(saved.keuken);
        setVegetarisch(Boolean(saved.vegetarisch));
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

  const changeFilter = contextSafe((next: { keuken: string | null; vegetarisch: boolean }) => {
    if (next.keuken === keuken && next.vegetarisch === vegetarisch) return; // niets veranderd
    const grid = gridRef.current;
    flipState.current = null;
    const changes = visibleIdsChanged(
      visible.map((r) => r.id),
      filterRecipes(recipes, next).map((r) => r.id),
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
    setVegetarisch(next.vegetarisch);
    try {
      window.sessionStorage.setItem(FILTER_KEY, JSON.stringify(next));
    } catch {
      // zie hierboven
    }
  });

  useEffect(() => {
    window.history.replaceState(null, "", pickHref("/demo/kies", picked, persons, diet));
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
  }, [picked, persons, diet]);

  useEffect(() => () => void (noteTimer.current && clearTimeout(noteTimer.current)), []);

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
      gsap.fromTo(barRef.current, { x: 0 }, { keyframes: { x: [-6, 6, -4, 4, 0] }, duration: 0.3, ease: "power1.inOut", clearProps: "transform" });
    } else if (next.ids.includes(id)) {
      const badge = gridRef.current?.querySelector<HTMLElement>(`[data-pop="${CSS.escape(id)}"]`);
      if (badge) gsap.fromTo(badge, { scale: 0.7 }, { scale: 1, duration: 0.25, ease: "back.out(2)", overwrite: true, clearProps: "transform" });
    }
  });

  const shownCost = price.state === "ready" ? price.cost : price.state === "loading" ? price.last : null;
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
      <form method="get" className="space-y-3 rounded-2xl border border-line bg-card p-4">
        <input type="hidden" name="p" value={persons} />
        {picked.map(id => <input key={id} type="hidden" name="r" value={id} />)}
        {filterFields}
        <button type="submit" className="min-h-11 w-full rounded-xl border border-line px-4 py-3 font-semibold">Pas filters toe</button>
      </form>
      <noscript>
        <p className="notice">Zet JavaScript aan om gerechten te kiezen. Je kunt de recepten zonder wel bekijken.</p>
      </noscript>

      <div className="flex items-center gap-2 text-sm">
        <label htmlFor="aantal-personen" className="text-soft">
          Aantal personen
        </label>
        <span className="relative inline-flex">
          <select
            id="aantal-personen"
            value={persons}
            onChange={(event) => setPersons(Number(event.target.value))}
            className="min-h-11 cursor-pointer appearance-none rounded-full border border-line bg-card py-0 pl-4 pr-9 text-sm font-medium text-ink"
          >
            {Array.from({ length: MAX_PERSONS - MIN_PERSONS + 1 }, (_, i) => MIN_PERSONS + i).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "persoon" : "personen"}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink">
            <Icon kind="chevron" />
          </span>
        </span>
      </div>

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
                    changeFilter({ keuken: null, vegetarisch });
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
                      changeFilter({ keuken: k, vegetarisch });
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

          <button
            type="button"
            aria-pressed={vegetarisch}
            onClick={() => changeFilter({ keuken, vegetarisch: !vegetarisch })}
            className={`${chip} ${vegetarisch ? "border-olive bg-olive text-on-ink" : chipOff}`}
          >
            Vegetarisch
          </button>
        </div>
      </div>

      {visible.length === 0 && (
        <p className="rounded-2xl border border-line bg-card p-4 text-sm/6">
          Geen gerechten met dit filter.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              changeFilter({ keuken: null, vegetarisch: false });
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
          return (
            <li
              key={recipe.id}
              data-card
              className={`relative overflow-hidden rounded-2xl border bg-card transition-shadow duration-200 ${shown ? "" : "hidden"} ${
                selected ? "border-terra ring-2 ring-terra" : "border-line"
              }`}
            >
              <Link href={pickHref(`/demo/recept/${recipe.id}`, picked, persons, diet)} prefetch={false} className="block">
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
              <button
                type="button"
                aria-pressed={selected}
                aria-label={selected ? `Haal ${recipe.naam} uit je keuze` : `Kies ${recipe.naam}`}
                onClick={() => toggle(recipe.id)}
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
              </button>
            </li>
          );
        })}
      </ul>

      <span className="sr-only" role="status" aria-live="polite">
        {announce}
      </span>

      <div className="on-bar fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
        <div
          ref={barRef}
          className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-on-ink shadow-lg md:max-w-3xl lg:max-w-5xl"
        >
          <div className="min-w-0">
            <span className="block text-sm font-semibold">
              {picked.length} van {MAX_RECIPES_PER_MENU} gekozen
            </span>
            <span className="block truncate text-xs tabular-nums opacity-80">
              {hiddenPicked > 0 && !fullNote && price.state !== "none" && shownCost !== null
                ? `ca. ${formatEuro(shownCost)} · ${hiddenPicked} buiten filter`
                : priceText}
            </span>
          </div>
          {canContinue ? (
            <Link
              href={pickHref("/demo/mandje", picked, persons, diet)}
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

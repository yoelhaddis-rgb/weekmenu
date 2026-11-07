"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "@/lib/algorithm/select";
import { filterRecipes, kitchenCounts, toggleSelection } from "@/lib/browse";
import { formatEuro } from "@/lib/format";
import { pickHref } from "@/lib/recipe-detail";
import { RecipePhoto } from "../../recipe-photo";

export interface PickerRecipe {
  id: string;
  naam: string;
  keuken: string;
  vegetarisch: boolean;
  tijd?: number;
}

type Price = { state: "none" } | { state: "loading" } | { state: "ready"; cost: number } | { state: "error" };

const ucfirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
function Icon({ kind }: { kind: "plus" | "check" }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "plus" ? <path d="M8 3v10M3 8h10" /> : <path d="M3 8.5l3.2 3.2L13 4.8" />}
    </svg>
  );
}

const chip = "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium";

/**
 * Het keuzescherm: filterchips, een raster met foto's, en een balk onderaan met wat je koos en wat het kost. De keuze
 * staat in de URL (replaceState), dus een herlaadbeurt of een link behoudt haar.
 */
export function Picker({ recipes, initialPicked }: { recipes: PickerRecipe[]; initialPicked: string[] }) {
  const [picked, setPicked] = useState(initialPicked);
  const [keuken, setKeuken] = useState<string | null>(null);
  const [vegetarisch, setVegetarisch] = useState(false);
  const [price, setPrice] = useState<Price>(initialPicked.length ? { state: "loading" } : { state: "none" });
  const [fullNote, setFullNote] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const visible = filterRecipes(recipes, { keuken, vegetarisch });
  const counts = kitchenCounts(recipes, vegetarisch);

  useEffect(() => {
    window.history.replaceState(null, "", pickHref("/demo/kies", picked));
    if (picked.length === 0) {
      setPrice({ state: "none" });
      return;
    }
    setPrice({ state: "loading" });
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/demo/prijs?${picked.map((id) => `r=${encodeURIComponent(id)}`).join("&")}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { cost: number | null };
        setPrice(body.cost === null ? { state: "error" } : { state: "ready", cost: body.cost });
      } catch (error) {
        if ((error as Error).name !== "AbortError") setPrice({ state: "error" });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [picked]);

  useEffect(() => () => void (noteTimer.current && clearTimeout(noteTimer.current)), []);

  function toggle(id: string) {
    const next = toggleSelection(picked, id);
    setPicked(next.ids);
    if (next.full) {
      setFullNote(true);
      if (noteTimer.current) clearTimeout(noteTimer.current);
      noteTimer.current = setTimeout(() => setFullNote(false), 3000);
    }
  }

  const priceText =
    fullNote
      ? "Vol: haal er eerst een gerecht weg"
      : price.state === "none"
        ? "Tik op de plus om te kiezen"
        : price.state === "loading"
          ? "Prijs berekenen…"
          : price.state === "error"
            ? "Prijs nu niet beschikbaar"
            : `ca. ${formatEuro(price.cost)} voor 2 personen`;
  const canContinue = picked.length >= MIN_RECIPES_PER_MENU;

  return (
    <div className="space-y-4">
      <noscript>
        <p className="notice">Zet JavaScript aan om gerechten te kiezen. Je kunt de recepten zonder wel bekijken.</p>
      </noscript>

      <div className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 py-2 backdrop-blur">
        <div role="group" aria-label="Filters" className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          <button
            type="button"
            aria-pressed={keuken === null}
            onClick={() => setKeuken(null)}
            className={`${chip} ${keuken === null ? "border-terra bg-terra text-on-terra" : "border-line bg-card text-ink"}`}
          >
            Alles
          </button>
          <button
            type="button"
            aria-pressed={vegetarisch}
            onClick={() => setVegetarisch(!vegetarisch)}
            className={`${chip} ${vegetarisch ? "border-olive bg-olive text-on-ink" : "border-line bg-card text-ink"}`}
          >
            Vegetarisch
          </button>
          {counts.map(({ keuken: k, count }) => (
            <button
              key={k}
              type="button"
              aria-pressed={keuken === k}
              onClick={() => setKeuken(keuken === k ? null : k)}
              className={`${chip} ${keuken === k ? "border-terra bg-terra text-on-terra" : "border-line bg-card text-ink"}`}
            >
              {ucfirst(k)} <span className="text-xs opacity-75">{count}</span>
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-4 text-sm/6">
          Geen gerechten met dit filter.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setKeuken(null);
              setVegetarisch(false);
            }}
          >
            Wis de filters
          </button>
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {visible.map((recipe, index) => {
            const selected = picked.includes(recipe.id);
            return (
              <li
                key={recipe.id}
                className={`relative overflow-hidden rounded-2xl border bg-card transition-shadow duration-200 ${selected ? "border-terra ring-2 ring-terra" : "border-line"}`}
              >
                <Link href={pickHref(`/demo/recept/${recipe.id}`, picked)} className="block">
                  <RecipePhoto id={recipe.id} name={recipe.naam} size="card" priority={index < 4} />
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
                    className={`flex size-8 items-center justify-center rounded-full shadow-md transition-colors duration-200 ${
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
      )}

      <div className="on-bar fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-on-ink shadow-lg md:max-w-3xl lg:max-w-5xl">
          <div aria-live="polite" className="min-w-0">
            <span className="block text-sm font-semibold">
              {picked.length} van {MAX_RECIPES_PER_MENU} gekozen
            </span>
            <span className="block truncate text-xs tabular-nums opacity-80">{priceText}</span>
          </div>
          {canContinue ? (
            <Link
              href={pickHref("/demo/mandje", picked)}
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

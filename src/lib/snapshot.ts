import { daysBetween } from "./algorithm/dates";
import type { Basket, Catalog, CandidateProduct } from "./algorithm/types";

export const MAX_SNAPSHOT_AGE_DAYS = 7;

/** Uitleesdatum voor een product zonder `gezien`: onbekend telt als verouderd, nooit als de datum van de rest. */
export const UNKNOWN_SEEN = "1970-01-01";

/** Weigert prijsdata die te oud is: AH-prijzen en bonussen wisselen wekelijks. */
export function assertSnapshotFresh(
  snapshotDate: string,
  today: string,
  maxAgeDays: number = MAX_SNAPSHOT_AGE_DAYS,
): void {
  const age = daysBetween(snapshotDate, today);
  if (age < 0) {
    throw new Error(`prijssnapshot van ${snapshotDate} ligt in de toekomst ten opzichte van ${today}`);
  }
  if (age > maxAgeDays) {
    throw new Error(
      `prijssnapshot van ${snapshotDate} is verouderd (${age} dagen, maximaal ${maxAgeDays}); leg de AH-prijzen opnieuw vast`,
    );
  }
}

/** De oudste van een rij ISO-datums; `fallback` als de rij leeg is. */
export function oldestDate(dates: string[], fallback: string): string {
  return dates.length === 0 ? fallback : dates.reduce((a, b) => (b < a ? b : a));
}

/**
 * De prijsdatum van een mandje: de OUDSTE `gezien` van de producten die erin zitten, want een mandje is zo vers
 * als zijn oudste prijs. Producten zonder `gezien` krijgen `fallback`; ook bij een leeg mandje (niets te kopen).
 */
export function basketPriceDate(basket: Basket, catalog: Catalog, fallback: string): string {
  const dates = basket.lines.flatMap((line) =>
    line.plan.packs.map(
      (pack) => catalog.products[line.ingredientId]?.find((p) => p.id === pack.productId)?.seen ?? fallback,
    ),
  );
  return oldestDate(dates, fallback);
}

/** De prijsdatum van een menu: de oudste van zijn opties (een optie zonder datum telt als `fallback`). */
export function optionsPriceDate(options: { priceDate?: string }[], fallback: string): string {
  return oldestDate(options.map((o) => o.priceDate ?? fallback), fallback);
}

/** Of de prijzen van deze datum op `today` nog binnen de maximale leeftijd vallen. */
export function isPriceDateFresh(date: string, today: string): boolean {
  try {
    assertSnapshotFresh(date, today);
    return true;
  } catch {
    return false;
  }
}

/**
 * Laat bonusprijzen vallen die verlopen zijn, nog niet zijn begonnen, of waarvan begin- of einddatum onbekend is.
 * De normale prijs blijft staan.
 */
export function withValidBonuses(
  products: CandidateProduct[],
  today: string,
): CandidateProduct[] {
  return products.map((product) => {
    if (product.bonusPrice === undefined) return product;
    const stillValid =
      product.bonusValidFrom !== undefined &&
      product.bonusValidUntil !== undefined &&
      daysBetween(product.bonusValidFrom, today) >= 0 &&
      daysBetween(today, product.bonusValidUntil) >= 0;
    if (stillValid) return product;
    const withoutBonus = { ...product };
    delete withoutBonus.bonusPrice;
    delete withoutBonus.bonusValidFrom;
    delete withoutBonus.bonusValidUntil;
    return withoutBonus;
  });
}

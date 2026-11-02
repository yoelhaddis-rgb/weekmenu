import { daysBetween } from "./algorithm/dates";
import type { CandidateProduct } from "./algorithm/types";

export const MAX_SNAPSHOT_AGE_DAYS = 7;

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

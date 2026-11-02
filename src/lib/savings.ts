import { daysBetween } from "./algorithm/dates";

export interface SavingsInput {
  /** HelloFresh-referentieprijs per portie, zonder bezorging. */
  referencePerPortion: number;
  /** ISO-datum waarop de referentieprijs is gecontroleerd. */
  referenceDate: string;
  /** Mandjekosten zonder AH-bezorging. */
  basketCost: number;
  portions: number;
  today: string;
}

export interface Savings {
  perPortion: number;
  basketPerPortion: number;
  /** Besparing als geheel percentage van de referentieprijs. */
  percentage: number;
}

export const MAX_REFERENCE_AGE_DAYS = 30;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Besparing per portie; null als de referentieprijs te oud is om te tonen. */
export function computeSavings(input: SavingsInput): Savings | null {
  if (input.portions <= 0) throw new Error("aantal porties moet groter zijn dan 0");
  if (daysBetween(input.referenceDate, input.today) > MAX_REFERENCE_AGE_DAYS) return null;

  const basketPerPortion = round2(input.basketCost / input.portions);
  const perPortion = round2(input.referencePerPortion - basketPerPortion);
  return {
    perPortion,
    basketPerPortion,
    percentage: Math.round((perPortion / input.referencePerPortion) * 100),
  };
}

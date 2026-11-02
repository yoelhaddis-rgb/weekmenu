import { daysBetween } from "./algorithm/dates";

const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const dayMonth = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "UTC" });

/** Bedrag zoals een Nederlander het schrijft: "€ 21,35" (met een gewone spatie). */
export function formatEuro(amount: number): string {
  return euro.format(amount).replace(/ /g, " ");
}

/** ISO-datum als "15 oktober". */
export function formatDateNl(iso: string): string {
  daysBetween(iso, iso); // valideert het formaat en dat de dag bestaat
  return dayMonth.format(new Date(`${iso}T00:00:00Z`));
}

/** "grieks en mexicaans" als "Grieks en Mexicaans". */
export function formatCuisines(label: string): string {
  return label
    .split(" en ")
    .map((name) => name.charAt(0).toUpperCase() + name.slice(1))
    .join(" en ");
}

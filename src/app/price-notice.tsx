import { todayInAmsterdam } from "@/lib/context";
import { priceAgeDays } from "@/lib/demo";
import { formatDateNl } from "@/lib/format";
import { MAX_SNAPSHOT_AGE_DAYS } from "@/lib/snapshot";

/** Waarschuwing als de prijzen van de demo ouder zijn dan de app zelf voor echte menu's toestaat. */
export function PriceNotice({ snapshotDate }: { snapshotDate: string }) {
  const age = priceAgeDays(todayInAmsterdam(), snapshotDate);
  if (age <= MAX_SNAPSHOT_AGE_DAYS) return null;
  return (
    <p role="note" className="rounded-xl bg-amber-100 px-4 py-3 text-sm/6 text-amber-900">
      Let op: dit is een momentopname. De prijzen zijn van {formatDateNl(snapshotDate)} ({age} dagen geleden) en de
      HelloFresh-prijs is ook niet van vandaag. In de winkel en in de AH-app kan het anders zijn. Het is de bedoeling
      de prijzen elke week te vernieuwen.
    </p>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseIsoDate(iso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error(`ongeldige datum "${iso}": verwacht YYYY-MM-DD`);
  }
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) {
    throw new Error(`ongeldige datum "${iso}": die dag bestaat niet`);
  }
  return ms;
}

/** Aantal hele dagen van `from` tot `to` (beide ISO-data, YYYY-MM-DD). */
export const daysBetween = (from: string, to: string) =>
  Math.round((parseIsoDate(to) - parseIsoDate(from)) / DAY_MS);


/** Dag-aritmetiek op een ISO-datum (YYYY-MM-DD). */
export const addDays = (iso: string, days: number) =>
  new Date(parseIsoDate(iso) + days * DAY_MS).toISOString().slice(0, 10);

export const isFriday = (iso: string) => new Date(parseIsoDate(iso)).getUTCDay() === 5;

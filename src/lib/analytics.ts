export const EVENT_TYPES = [
  "menu_aangemaakt",
  "pagina_geopend",
  "optie_gekozen",
  "recept_gewisseld",
  "keuken_gekozen",
  "onboarding_klaar",
  "review_opgeslagen",
  "bevestigd",
  "wtp_antwoord",
  "prijs_antwoord",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

/** Een stap die een klant zet. Geen IP, geen user agent: alleen wie (pseudoniem), welk menu en wat. */
export interface AppEvent {
  id: string;
  customerId: string;
  menuId?: string;
  type: EventType;
  /** ISO-tijdstip. */
  at: string;
  /** Bij `wtp_antwoord` het gekozen antwoord; bij `prijs_antwoord` "antwoord|bedrag in AH|bedrag dat wij noemden". */
  detail?: string;
}

export interface Report {
  /** Aantal menu's waarvoor een bericht is gemaakt. */
  menus: number;
  /** Per stap: voor hoeveel verschillende menu's die stap is gezet. */
  steps: Record<EventType, number>;
  /** Per antwoord: hoeveel klanten, op basis van hun laatste antwoord. */
  willingness: Record<string, number>;
  /** Of het bedrag dat wij noemden klopte met wat de klant in AH zag, op basis van het laatste antwoord per menu. */
  priceAccuracy: {
    answers: Record<string, number>;
    /** Aantal antwoorden waarbij de klant ook het bedrag uit AH invulde. */
    withAmount: number;
    /** Gemiddelde afwijking in procenten van wat AH toonde ten opzichte van ons bedrag (positief = AH duurder). */
    avgDeviationPct: number | null;
    avgAbsDeviationPct: number | null;
  };
}

export function buildReport(events: AppEvent[]): Report {
  const menusPerStep = new Map<EventType, Set<string>>(EVENT_TYPES.map((type) => [type, new Set()]));
  const latestAnswer = new Map<string, AppEvent>();
  const latestPrice = new Map<string, AppEvent>();

  for (const event of events) {
    if (event.menuId !== undefined) menusPerStep.get(event.type)?.add(event.menuId);
    if (event.type === "wtp_antwoord" && event.detail !== undefined) {
      const previous = latestAnswer.get(event.customerId);
      if (!previous || event.at >= previous.at) latestAnswer.set(event.customerId, event);
    }
    if (event.type === "prijs_antwoord" && event.detail !== undefined && event.menuId !== undefined) {
      const previous = latestPrice.get(event.menuId);
      if (!previous || event.at >= previous.at) latestPrice.set(event.menuId, event);
    }
  }

  const willingness: Record<string, number> = {};
  for (const { detail } of latestAnswer.values()) willingness[detail!] = (willingness[detail!] ?? 0) + 1;

  const answers: Record<string, number> = {};
  const deviations: number[] = [];
  for (const { detail } of latestPrice.values()) {
    const [answer, amount, quoted] = detail!.split("|");
    answers[answer] = (answers[answer] ?? 0) + 1;
    const real = Number(amount);
    const ours = Number(quoted);
    if (amount && Number.isFinite(real) && real > 0 && Number.isFinite(ours) && ours > 0) {
      deviations.push(((real - ours) / ours) * 100);
    }
  }
  const mean = (values: number[]) => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

  return {
    menus: menusPerStep.get("menu_aangemaakt")!.size,
    steps: Object.fromEntries(EVENT_TYPES.map((type) => [type, menusPerStep.get(type)!.size])) as Report["steps"],
    willingness,
    priceAccuracy: {
      answers,
      withAmount: deviations.length,
      avgDeviationPct: mean(deviations),
      avgAbsDeviationPct: mean(deviations.map(Math.abs)),
    },
  };
}

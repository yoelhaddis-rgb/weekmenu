import { formatCuisines, formatDateNl, formatEuro } from "../format";
import type { Savings } from "../savings";

export interface MessageInput {
  voornaam: string;
  keuken: string;
  recipeNames: string[];
  cost: number;
  savings: Savings | null;
  link: string;
  validUntil: string;
  /** Datum van de prijssnapshot. */
  priceDate: string;
  /** Alles wat nodig is staat al in huis: er is geen mandje om te vullen. */
  nothingToBuy?: boolean;
}

/** De tekst van het wekelijkse WhatsApp-bericht: platte tekst, zonder opmaak. */
export function buildWeeklyMessage(input: MessageInput): string {
  const recipes = input.recipeNames.map((name, i) => `${i + 1}. ${name}`).join("\n");
  const lines = [
    `Hoi ${input.voornaam}!`,
    `Dit is je weekmenu: ${formatCuisines(input.keuken)}.`,
    recipes,
  ];
  if (!input.nothingToBuy) {
    lines.push(`Je mandje bij Albert Heijn kost ${formatEuro(input.cost)} voor 3 maaltijden voor 2 personen.`);
  }

  const savings = input.savings;
  if (!input.nothingToBuy && savings && savings.percentage > 0) {
    const helloFresh = Math.round((savings.basketPerPortion + savings.perPortion) * 100) / 100;
    lines.push(
      `Dat is ${formatEuro(savings.basketPerPortion)} per portie, ongeveer ${savings.percentage}% goedkoper dan HelloFresh (${formatEuro(helloFresh)} per portie). Prijzen van ${formatDateNl(input.priceDate)}, zonder bezorging.`,
    );
  }

  lines.push(
    input.nothingToBuy
      ? `Alles wat je nodig hebt heb je al in huis. Bekijk je menu: ${input.link}`
      : `Bekijk je menu en vul je mandje met één tik: ${input.link}`,
    `De link werkt t/m ${formatDateNl(input.validUntil)}.`,
  );
  return lines.join("\n\n");
}

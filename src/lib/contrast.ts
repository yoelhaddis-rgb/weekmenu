/** WCAG-contrast tussen twee kleuren (#rrggbb), om te bewaken dat het thema leesbaar blijft. */

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relatieve helderheid van een kleur in #rrggbb-vorm: 0 is zwart, 1 is wit. */
export function relativeLuminance(hex: string): number {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`geen kleur in #rrggbb-vorm: "${hex}"`);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrastverhouding van 1 (gelijk) tot 21 (zwart op wit). AA vraagt 4,5 voor gewone tekst en 7 voor AAA. */
export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [relativeLuminance(a), relativeLuminance(b)];
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

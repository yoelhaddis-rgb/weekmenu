/**
 * Allergiemelding (launchlijst item 5). We hebben geen allergeneninformatie per product, dus we filteren er niet op en
 * zeggen dat eerlijk. De vraag naar welke allergie of eis een filter zou helpen laat zien of een allergiefilter later de moeite waard is.
 * Geen vrij-van-claims: zie .claude/CLAUDE.md (nooit "allergeenvrij" of "glutenvrij").
 */
export const ALLERGY_NOTICE =
  "Let op bij allergieën: we filteren niet op allergenen. Controleer altijd het etiket in de AH-app of op de verpakking.";

export const ALLERGY_QUESTION = "Voor welke allergie of eis zou een filter je helpen? Laat het ons weten";

export interface AllergyNoticeContent {
  text: string;
  question: string;
  /** Link naar het feedbackformulier; null als er geen formulier is ingesteld (dan tonen we geen link). */
  href: string | null;
}

export function allergyNotice(feedbackUrl: string | null): AllergyNoticeContent {
  return { text: ALLERGY_NOTICE, question: ALLERGY_QUESTION, href: feedbackUrl };
}

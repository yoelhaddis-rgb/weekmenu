const MESSAGES: Record<string, string> = {
  leeg: "Je hebt nog niets ingevuld. Beantwoord minstens één vraag en verstuur dan opnieuw.",
  ongeldig: "Een van je keuzes snappen we niet. Probeer het opnieuw.",
  "te-vaak": "Er zijn net te veel reacties verstuurd. Probeer het over 10 minuten opnieuw.",
  fout: "Het opslaan is niet gelukt, dus je reactie is niet aangekomen. Probeer het zo nog eens.",
};

/** Foutmelding bij een code uit het adres; onbekende of verzonnen codes geven de algemene fout. */
export function feedbackErrorMessage(code: string): string {
  return Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : MESSAGES.fout;
}

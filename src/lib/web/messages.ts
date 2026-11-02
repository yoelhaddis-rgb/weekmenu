export type NoticeCode = string;

const REASON_CODES: Record<string, NoticeCode> = {
  "al bevestigd": "al-bevestigd",
  "prijzen verouderd": "prijzen-verouderd",
  "producten niet meer beschikbaar": "producten",
  "recept niet meer beschikbaar": "recept",
  "geen menu mogelijk met die keuze": "keuze-onmogelijk",
  "onbekende keuken": "keuze-ongeldig",
  "kies hoogstens 2 keukens": "keuze-ongeldig",
  "kies twee verschillende keukens": "keuze-ongeldig",
  "recept zit niet in het menu": "wissel",
  "recept zit al in het menu": "wissel",
  "optie bestaat niet": "optie",
  "ongeldig antwoord": "antwoord",
  "nog niet bevestigd": "prijs-eerst",
  "ongeldig bedrag": "bedrag",
  verlopen: "verlopen",
  ongeldig: "ongeldig",
  vervangen: "vervangen",
};

const NOTICES: Record<NoticeCode, { tone: "ok" | "fout"; text: string }> = {
  opgeslagen: { tone: "ok", text: "Je keuze is opgeslagen en de prijzen zijn bijgewerkt." },
  herprijsd: { tone: "ok", text: "De prijzen zijn opnieuw berekend; controleer het mandje nog even." },
  bedankt: { tone: "ok", text: "Bedankt voor je antwoord! Er wordt niets afgeschreven." },
  "prijs-bedankt": { tone: "ok", text: "Bedankt! Zo leren we hoe nauwkeurig onze prijzen zijn." },
  "prijs-eerst": { tone: "fout", text: "Je kunt dit invullen nadat je naar AH bent gegaan en je mandje hebt gezien." },
  bedrag: { tone: "fout", text: "Dat bedrag snappen we niet. Vul het totaal uit AH in, bijvoorbeeld 18,40, of laat het leeg." },
  antwoord: { tone: "fout", text: "Dat antwoord kennen we niet. Kies een van de opties." },
  keuken: { tone: "ok", text: "Je keuze is opgeslagen en je menu is opnieuw samengesteld. We onthouden dit voor de volgende weken." },
  "keuze-onmogelijk": { tone: "fout", text: "Met die keuze lukt het deze week niet om een menu te maken. Je huidige menu blijft zoals het was; kies een andere keuken." },
  "keuze-ongeldig": { tone: "fout", text: "Die keuze snappen we niet. Kies één keuken, of twee verschillende." },
  gewisseld: { tone: "ok", text: "Recept vervangen en prijzen bijgewerkt." },
  wissel: { tone: "fout", text: "Die wissel kan niet. Kies een ander recept." },
  klaar: { tone: "ok", text: "Alles wat je nodig hebt heb je al in huis: je hoeft niets te kopen." },
  "al-bevestigd": {
    tone: "fout",
    text: "Dit menu is al bevestigd. Open je AH-app of gebruik de afvinklijst onderaan.",
  },
  "prijzen-verouderd": {
    tone: "fout",
    text: "De prijzen van dit menu zijn verouderd. Wacht op het bericht van volgende week.",
  },
  producten: { tone: "fout", text: "Een of meer producten zijn niet meer beschikbaar. We maken een nieuw menu voor je." },
  recept: { tone: "fout", text: "Een recept uit dit menu is niet meer beschikbaar. We maken een nieuw menu voor je." },
  optie: { tone: "fout", text: "Die optie bestaat niet." },
  verlopen: { tone: "fout", text: "Deze link is verlopen." },
  ongeldig: { tone: "fout", text: "Deze link is niet geldig." },
  vervangen: { tone: "fout", text: "Dit menu is vervangen door een nieuwer menu." },
  fout: { tone: "fout", text: "Er ging iets mis. Probeer het zo nog eens." },
};

/** Zet een reden uit de service om naar een vaste code, zodat nooit vrije tekst in de URL terechtkomt. */
export function codeForReason(reason: string): NoticeCode {
  return Object.hasOwn(REASON_CODES, reason) ? REASON_CODES[reason] : "fout";
}

/** Tekst bij een code uit de URL; onbekende codes geven niets terug. */
export function noticeText(code: string | undefined): { tone: "ok" | "fout"; text: string } | null {
  if (code === undefined || !Object.hasOwn(NOTICES, code)) return null;
  return NOTICES[code];
}

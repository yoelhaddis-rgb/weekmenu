/** Kleine Nederlandse tekstbewerking voor het receptadvies: kleine letters, zonder accenten, ruwe woordstam. */
export function normaliseer(tekst: string): string {
  return tekst.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "");
}

export function woorden(tekst: string): string[] {
  return normaliseer(tekst).match(/[a-z0-9]+/g) ?? [];
}

/** Ruwe stam: "tomaten" en "tomaat", "romige" en "romig", "olijven" en "olijf" vallen samen. */
export function stam(woord: string): string {
  const w = woord.replace(/([aeou])\1/g, "$1");
  const kort = w.replace(/(tjes|jes|en|s|e)$/, "");
  const basis = kort.length >= 3 ? kort : w;
  return basis.replace(/([b-df-hj-np-tv-z])\1$/, "$1").replace(/v$/, "f").replace(/z$/, "s");
}

/** De enige losse woorden die een gerecht omschrijven; alles daarbuiten kan een eis zijn en wordt niet stil overgeslagen. */
export const ZOEKWOORDEN = new Set(
  ("curry soep salade stamppot hutspot risotto oven ovenschotel schotel saus bowl burrito quesadilla taco fajita enchilada gyros keftedes kofte gehaktbal gehaktballen dal nasi bami goreng teriyaki tikka masala " +
    "chili guacamole romig pittig kruidig hartig krokant knapperig mild zoet gevuld warm stevig thais roerbak menemen pilav norma arrabbiata tzatziki keema aloo gobi puree").split(" ").map(stam),
);

export const STOPWOORDEN = new Set(
  ("ik je jij we wij u me mij mijn heb hebt hebben wil wilt graag zou willen kan kun kunnen mag iets wat dat die dit deze de het een en met voor van op in uit aan bij te er is ben zijn was " +
    "wel maar ook nog als dan om naar toe geef geeft alle eten maken koken kook recept recepten gerecht gerechten maaltijd maaltijden avondeten diner thuis klaar tafel vanavond vandaag morgen liefst " +
    "zoek zoeken lust hou houd veel lekker lekkere hoeveel welke wie nu erin ermee daarmee").split(" "),
);

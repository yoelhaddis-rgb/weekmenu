import type { Coverage, StockEntry } from "../algorithm/pantry";
import type { ReviewItem } from "../algorithm/review";
import type { HistoryEntry } from "../algorithm/select";
import type { Basket, Catalog, Recipe } from "../algorithm/types";
import type { BasketItem } from "../ah";
import type { Savings } from "../savings";

export interface Reference {
  /** HelloFresh-prijs per portie zonder bezorging. */
  prijsPerPortie: number;
  /** ISO-datum waarop de prijs is gecontroleerd. */
  datum: string;
  bron: string;
  portiesPerBox: number;
}

export interface ShoppingLine {
  /** Het ingrediënt waarvoor dit product in het mandje zit. */
  ingredientId: string;
  productId: string;
  name: string;
  count: number;
  unitPrice: number;
  lineCost: number;
}

/** Wat de klant van een optie te zien krijgt. */
export interface PublicMenuOption {
  recipeIds: string[];
  /** Mandjekosten in euro, zonder AH-bezorging. */
  cost: number;
  /** Mandjekosten per portie, uitgaand van 2 personen per recept. */
  perPortion: number;
  items: BasketItem[];
  shoppingList: ShoppingLine[];
  review: ReviewItem[];
  savings: Savings | null;
  /** Oudste uitleesdatum (`gezien`) van de producten in dit mandje: de datum van de prijzen. Ontbreekt bij menu's van vóór deze wijziging. */
  priceDate?: string;
  /** AH-link die het mandje vult; null als alles al in huis is. */
  url: string | null;
  /** Ingrediënten waarvan de klant de vervanging afwees; die koopt hij zelf en staan niet in het mandje. */
  selfArranged: string[];
}

/** Een opgeslagen optie: de publieke inhoud plus wat nodig is om de voorraad af te boeken. */
export interface MenuOption extends PublicMenuOption {
  basket: Basket;
  coverage: Coverage[];
}

export interface MenuContext {
  recipes: Recipe[];
  catalog: Catalog;
  reference: Reference;
  /** ISO-datum (YYYY-MM-DD). */
  today: string;
  /** Voor hoeveel personen de recepten in `recipes` zijn uitgeschreven; zonder waarde 2. */
  persons?: number;
  /** Terugvaldatum voor producten zonder `gezien` (prijsdatum van de hele catalogus). */
  snapshotDate?: string;
}

/** Wat de klant zelf over de keukens van zijn menu heeft gekozen. */
export interface CuisinePreference {
  /** Gekozen keukens: leeg = verras me, 1 = alleen die keuken, 2 = in elk menu komen beide voor. */
  cuisines: string[];
  /** Eén keuken, zonder dat de klant er een noemt: het algoritme kiest de goedkoopste. Alleen met een lege `cuisines`. */
  single?: boolean;
}

export interface CustomerState {
  history: HistoryEntry[];
  stock: StockEntry[];
  /** Blijft gelden voor de volgende weken, tot de klant het wijzigt. */
  cuisinePreference?: CuisinePreference;
  /** Aantal recepten per weekmenu (2 tot 6). Zonder waarde (oudere klanten) telt 3. */
  aantalRecepten?: number;
}

export interface Problem {
  severity: "fout" | "waarschuwing";
  bericht: string;
}

export interface Customer extends CustomerState {
  id: string;
  naam: string;
  whatsappOptIn: boolean;
  /** Telefoonnummer in internationaal formaat, alleen voor WhatsApp-berichten. */
  telefoon?: string;
  /** Tijdstip van de toestemming voor WhatsApp-berichten; leeg betekent geen toestemming. */
  whatsappOptInAt?: string;
  /** true zodra de cold-start-checklist is ingevuld. */
  onboardingDone: boolean;
  /** Menu's waarvan het mandje al van de voorraad is afgeboekt; voorkomt dubbel afboeken na een crash. */
  settledMenuIds?: string[];
  createdAt: string;
}

export interface WeeklyMenu {
  id: string;
  customerId: string;
  /** ISO-datum van de vrijdag waarop dit menu is verstuurd. */
  weekOf: string;
  /** Laatste dag waarop de tokenlink werkt. */
  validUntil: string;
  /** SHA-256 van het token; het token zelf wordt niet opgeslagen. */
  tokenHash: string;
  keuken: string;
  snapshotDate: string;
  options: MenuOption[];
  chosen: number;
  /** Ingrediënten waarvan de klant aangaf ze niet in huis te hebben. */
  notInStock: string[];
  /** Ingrediënten waarvan de klant de vervangende producten afwees. */
  rejected: string[];
  createdAt: string;
  /** Moment waarop de klant naar AH is doorgestuurd; daarna telt het mandje als aankoop. */
  confirmedAt?: string;
  /** Gezet als een nieuw menu voor dezelfde week dit menu heeft vervangen; de tokenlink werkt dan niet meer. */
  supersededAt?: string;
}

/** Veilige weergave voor pagina's: geen telefoonnummer, voorraad, geschiedenis, token of interne id's. */
export interface MenuView {
  cuisinePreference: CuisinePreference;
  /** Datum van de prijssnapshot waarmee dit menu is geprijsd. */
  snapshotDate: string;
  voornaam: string;
  weekOf: string;
  validUntil: string;
  /** De keuken(s) van het voorgestelde beste menu, voor het bericht. Volgt geen wissels of keuzes van de klant: de pagina rekent dat zelf uit de recepten. */
  keuken: string;
  options: PublicMenuOption[];
  chosen: number;
  notInStock: string[];
  rejected: string[];
  onboardingDone: boolean;
  confirmed: boolean;
}

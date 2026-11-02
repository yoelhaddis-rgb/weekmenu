import type { AppEvent } from "../analytics";
import type { Customer, WeeklyMenu } from "../weekly/types";

/** Opslag voor klanten en weekmenu's. Implementaties moeten kopieën teruggeven, nooit hun interne objecten. */
export interface Store {
  getCustomer(id: string): Promise<Customer | null>;
  listCustomers(): Promise<Customer[]>;
  saveCustomer(customer: Customer): Promise<void>;
  saveMenu(menu: WeeklyMenu): Promise<void>;
  getMenu(id: string): Promise<WeeklyMenu | null>;
  getMenuByTokenHash(hash: string): Promise<WeeklyMenu | null>;
  /** Menu's van één klant, nieuwste eerst. */
  listMenus(customerId: string): Promise<WeeklyMenu[]>;
  appendEvent(event: AppEvent): Promise<void>;
  /** Gebeurtenissen, oudste eerst; van één klant of van iedereen. */
  listEvents(customerId?: string): Promise<AppEvent[]>;
  /**
   * Verwijdert een klant én al zijn menu's en gebeurtenissen. Eerst de menu's, dan de klant, zodat een crash halverwege bij een
   * nieuwe poging gewoon wordt afgemaakt. Geeft false als de klant niet bestond.
   */
  deleteCustomer(id: string): Promise<boolean>;
}

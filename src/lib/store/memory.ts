import type { AppEvent } from "../analytics";
import type { Customer, WeeklyMenu } from "../weekly/types";
import { assertSafeId } from "./ids";
import type { Store } from "./types";

/** Opslag in het geheugen: voor tests en lokaal proberen. */
export class MemoryStore implements Store {
  private customers = new Map<string, Customer>();
  private menus = new Map<string, WeeklyMenu>();
  private events = new Map<string, AppEvent>();

  async getCustomer(id: string): Promise<Customer | null> {
    const found = this.customers.get(id);
    return found ? structuredClone(found) : null;
  }

  async listCustomers(): Promise<Customer[]> {
    return [...this.customers.values()].map((c) => structuredClone(c));
  }

  async saveCustomer(customer: Customer): Promise<void> {
    assertSafeId(customer.id);
    this.customers.set(customer.id, structuredClone(customer));
  }

  async saveMenu(menu: WeeklyMenu): Promise<void> {
    assertSafeId(menu.id);
    const clash = [...this.menus.values()].find((m) => m.tokenHash === menu.tokenHash && m.id !== menu.id);
    if (clash) throw new Error("tokenhash bestaat al bij een ander menu");
    this.menus.set(menu.id, structuredClone(menu));
  }

  async getMenu(id: string): Promise<WeeklyMenu | null> {
    const found = this.menus.get(id);
    return found ? structuredClone(found) : null;
  }

  async getMenuByTokenHash(hash: string): Promise<WeeklyMenu | null> {
    const found = [...this.menus.values()].find((m) => m.tokenHash === hash);
    return found ? structuredClone(found) : null;
  }

  async appendEvent(event: AppEvent): Promise<void> {
    assertSafeId(event.id);
    if (!this.customers.has(event.customerId)) throw new Error(`klant "${event.customerId}" niet gevonden`);
    this.events.set(event.id, structuredClone(event));
  }

  async listEvents(customerId?: string): Promise<AppEvent[]> {
    return [...this.events.values()]
      .filter((e) => customerId === undefined || e.customerId === customerId)
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((e) => structuredClone(e));
  }

  async deleteCustomer(id: string): Promise<boolean> {
    for (const [menuId, menu] of this.menus) if (menu.customerId === id) this.menus.delete(menuId);
    for (const [eventId, event] of this.events) if (event.customerId === id) this.events.delete(eventId);
    return this.customers.delete(id);
  }

  async listMenus(customerId: string): Promise<WeeklyMenu[]> {
    return [...this.menus.values()]
      .filter((m) => m.customerId === customerId)
      .sort((a, b) => b.weekOf.localeCompare(a.weekOf) || b.createdAt.localeCompare(a.createdAt))
      .map((m) => structuredClone(m));
  }
}

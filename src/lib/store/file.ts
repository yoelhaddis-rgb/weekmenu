import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { AppEvent } from "../analytics";
import type { Customer, WeeklyMenu } from "../weekly/types";
import { assertSafeId } from "./ids";
import type { Store } from "./types";

/**
 * Opslag in twee JSON-bestanden, bedoeld voor de pilot (enkele server, enkele proces).
 * Schrijfacties lopen achter elkaar en gaan via een tijdelijk bestand, zodat een crash nooit een half bestand achterlaat.
 */
/** Eén wachtrij per map, gedeeld door alle instanties in het proces (ook als Next.js de module dupliceert). */
const queues: Map<string, Promise<unknown>> = ((
  globalThis as { __weekmenuFileQueues?: Map<string, Promise<unknown>> }
).__weekmenuFileQueues ??= new Map());

export class FileStore implements Store {
  constructor(readonly dir: string) {}

  private async enqueue<T>(task: () => Promise<T>): Promise<T> {
    const key = resolve(this.dir);
    const previous = queues.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    const tail = run.catch(() => undefined);
    queues.set(key, tail);
    try {
      return await run;
    } finally {
      if (queues.get(key) === tail) queues.delete(key);
    }
  }

  private async read<T>(name: string): Promise<Record<string, T>> {
    try {
      return JSON.parse(await readFile(join(this.dir, name), "utf8")) as Record<string, T>;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
  }

  private async write<T>(name: string, data: Record<string, T>): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const target = join(this.dir, name);
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(data, null, 2));
    await rename(temp, target);
  }

  private async upsert<T extends { id: string }>(
    name: string,
    item: T,
    check?: (all: Record<string, T>) => void,
  ): Promise<void> {
    assertSafeId(item.id);
    return this.enqueue(async () => {
      const all = await this.read<T>(name);
      check?.(all);
      all[item.id] = item;
      await this.write(name, all);
    });
  }

  getCustomer(id: string): Promise<Customer | null> {
    return this.enqueue(async () => {
      const all = await this.read<Customer>("customers.json");
      return Object.hasOwn(all, id) ? all[id] : null;
    });
  }

  listCustomers(): Promise<Customer[]> {
    return this.enqueue(async () => Object.values(await this.read<Customer>("customers.json")));
  }

  saveCustomer(customer: Customer): Promise<void> {
    return this.upsert("customers.json", customer);
  }

  saveMenu(menu: WeeklyMenu): Promise<void> {
    return this.upsert("menus.json", menu, (all) => {
      const clash = Object.values(all).find((m) => m.tokenHash === menu.tokenHash && m.id !== menu.id);
      if (clash) throw new Error("tokenhash bestaat al bij een ander menu");
    });
  }

  getMenu(id: string): Promise<WeeklyMenu | null> {
    return this.enqueue(async () => {
      const all = await this.read<WeeklyMenu>("menus.json");
      return Object.hasOwn(all, id) ? all[id] : null;
    });
  }

  getMenuByTokenHash(hash: string): Promise<WeeklyMenu | null> {
    return this.enqueue(
      async () => Object.values(await this.read<WeeklyMenu>("menus.json")).find((m) => m.tokenHash === hash) ?? null,
    );
  }

  async appendEvent(event: AppEvent): Promise<void> {
    assertSafeId(event.id);
    return this.enqueue(async () => {
      const customers = await this.read<Customer>("customers.json");
      if (!Object.hasOwn(customers, event.customerId)) throw new Error(`klant "${event.customerId}" niet gevonden`);
      const events = await this.read<AppEvent>("events.json");
      events[event.id] = event;
      await this.write("events.json", events);
    });
  }

  listEvents(customerId?: string): Promise<AppEvent[]> {
    return this.enqueue(async () =>
      Object.values(await this.read<AppEvent>("events.json"))
        .filter((e) => customerId === undefined || e.customerId === customerId)
        .sort((a, b) => a.at.localeCompare(b.at)),
    );
  }

  deleteCustomer(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const menus = await this.read<WeeklyMenu>("menus.json");
      const kept = Object.fromEntries(Object.entries(menus).filter(([, m]) => m.customerId !== id));
      if (Object.keys(kept).length !== Object.keys(menus).length) await this.write("menus.json", kept);

      const events = await this.read<AppEvent>("events.json");
      const keptEvents = Object.fromEntries(Object.entries(events).filter(([, e]) => e.customerId !== id));
      if (Object.keys(keptEvents).length !== Object.keys(events).length) await this.write("events.json", keptEvents);

      const customers = await this.read<Customer>("customers.json");
      if (!Object.hasOwn(customers, id)) return false;
      delete customers[id];
      await this.write("customers.json", customers);
      return true;
    });
  }

  listMenus(customerId: string): Promise<WeeklyMenu[]> {
    return this.enqueue(async () =>
      Object.values(await this.read<WeeklyMenu>("menus.json"))
        .filter((m) => m.customerId === customerId)
        .sort((a, b) => b.weekOf.localeCompare(a.weekOf) || b.createdAt.localeCompare(a.createdAt)),
    );
  }
}

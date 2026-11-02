import type { Basket } from "./algorithm/types";

export interface BasketItem {
  productId: string;
  count: number;
}

const ADD_MULTIPLE_URL = "https://www.ah.nl/mijnlijst/add-multiple";

export function basketToItems(basket: Basket): BasketItem[] {
  return basket.lines.flatMap((line) =>
    line.plan.packs.map((pack) => ({ productId: pack.productId, count: pack.count })),
  );
}

/** Bouwt de AH-link die meerdere producten tegelijk in het mandje van de ingelogde klant zet. */
export function buildAddMultipleUrl(items: BasketItem[]): string {
  if (items.length === 0) throw new Error("de lijst met producten is leeg");

  const counts = new Map<string, number>();
  for (const { productId, count } of items) {
    if (!/^\d+$/.test(productId)) {
      throw new Error(`ongeldig product-id "${productId}": verwacht alleen cijfers`);
    }
    if (!Number.isInteger(count) || count <= 0) {
      throw new Error(`ongeldig aantal ${count} voor product ${productId}: verwacht een positief geheel getal`);
    }
    counts.set(productId, (counts.get(productId) ?? 0) + count);
  }

  const params = [...counts].map(([id, count]) => `p=${id}:${count}`).join("&");
  return `${ADD_MULTIPLE_URL}?${params}`;
}

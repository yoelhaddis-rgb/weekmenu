import type { CandidateProduct, PackageChoice, PackagePlan } from "./types";

const EPS = 1e-9;
/** Meer dan dit aantal verpakkingen van één product is vrijwel zeker een eenheidsfout in de data. */
const MAX_PACKS = 100;

const toCents = (euro: number) => Math.round(euro * 100);
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

interface Option {
  product: CandidateProduct;
  unitPrice: number;
  cents: number;
  maxCount: number;
}

interface Score {
  cents: number;
  waste: number;
  packCount: number;
  counts: number[];
}

/** Kosten eerst, dan kleinste restant, dan minste verpakkingen, dan een vaste volgorde op product-id. */
const isBetter = (a: Score, b: Score) => {
  if (a.cents !== b.cents) return a.cents < b.cents;
  if (a.waste !== b.waste) return a.waste < b.waste;
  if (a.packCount !== b.packCount) return a.packCount < b.packCount;
  for (let i = 0; i < a.counts.length; i++) {
    if (a.counts[i] !== b.counts[i]) return a.counts[i] > b.counts[i];
  }
  return false;
};

function toOption(product: CandidateProduct): Option {
  if (!Number.isFinite(product.size) || product.size <= 0) {
    throw new Error(`ongeldige verpakkingsgrootte voor product "${product.id}": ${product.size}`);
  }
  const unitPrice = Math.min(product.price, product.bonusPrice ?? product.price);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new Error(`ongeldige prijs voor product "${product.id}": ${unitPrice}`);
  }
  return { product, unitPrice, cents: toCents(unitPrice), maxCount: 0 };
}

/** Haalt overbodige kandidaten weg: identieke producten (laagste id wint) en producten die door een grotere, goedkopere verpakking worden verslagen. */
function pruneDominated(options: Option[]): Option[] {
  return options.filter(
    (a) =>
      !options.some(
        (b) =>
          b !== a &&
          ((b.product.size >= a.product.size && b.cents < a.cents) ||
            (b.product.size === a.product.size && b.cents === a.cents && b.product.id < a.product.id)),
      ),
  );
}

/** Kiest de goedkoopste combinatie hele verpakkingen die `need` dekt; bij gelijke kosten het kleinste restant. */
export function planPackages(
  need: number,
  candidates: CandidateProduct[],
): PackagePlan {
  if (candidates.length === 0) {
    throw new Error("geen kandidaatproducten beschikbaar");
  }
  if (!Number.isFinite(need) || need < 0) {
    throw new Error(`ongeldige behoefte: ${need}`);
  }

  const options = pruneDominated(
    candidates.map(toOption).sort((a, b) => a.product.id.localeCompare(b.product.id)),
  );
  if (need <= EPS) return { packs: [], cost: 0, waste: 0 };

  const largest = Math.max(...options.map((o) => o.product.size));
  if (Math.ceil(need / largest - EPS) > MAX_PACKS) {
    throw new Error(
      `onredelijk veel verpakkingen nodig (behoefte ${need}, grootste verpakking ${largest}); controleer de eenheden`,
    );
  }
  for (const option of options) {
    option.maxCount = Math.min(Math.ceil(need / option.product.size - EPS), MAX_PACKS);
  }

  let bestScore: Score | null = null;
  const counts: number[] = new Array(options.length).fill(0);

  const search = (index: number, covered: number, cents: number, packCount: number) => {
    if (bestScore && cents > bestScore.cents) return;
    if (index === options.length) {
      if (covered < need - EPS) return;
      const score: Score = { cents, waste: round6(covered - need), packCount, counts: [...counts] };
      if (!bestScore || isBetter(score, bestScore)) bestScore = score;
      return;
    }
    const option = options[index];
    for (let count = 0; count <= option.maxCount; count++) {
      counts[index] = count;
      search(
        index + 1,
        covered + count * option.product.size,
        cents + count * option.cents,
        packCount + count,
      );
    }
    counts[index] = 0;
  };

  search(0, 0, 0, 0);

  const best = bestScore as Score | null;
  if (!best) throw new Error("geen combinatie van verpakkingen dekt de behoefte");

  const packs: PackageChoice[] = options.flatMap((option, i) =>
    best.counts[i] > 0
      ? [
          {
            productId: option.product.id,
            count: best.counts[i],
            size: option.product.size,
            unitPrice: option.unitPrice,
          },
        ]
      : [],
  );

  return { packs, cost: best.cents / 100, waste: best.waste };
}

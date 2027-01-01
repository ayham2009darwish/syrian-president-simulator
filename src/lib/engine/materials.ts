/** A physical flow is in whole batches, not dollars. The storage and sales
 * fractions are scenario assumptions, not measured market statistics. */
export interface MaterialFlow {
  opening: number;
  supplied: number;
  imported: number;
  produced: number;
  consumed: number;
  sold: number;
  spoiled: number;
  distributed: number;
  closing: number;
}

export type MaterialLedger = Record<string, MaterialFlow>;
export const BATCH_VALUE_USD = 350_000;
export const INPUT_PRICE_USD = 80_000;

export function materialFlow(ledger: MaterialLedger, inventory: Record<string, number>, name: string) {
  if (!Object.hasOwn(ledger, name)) {
    const opening = inventory[name] ?? 0;
    ledger[name] = { opening, supplied: 0, imported: 0, produced: 0, consumed: 0,
      sold: 0, spoiled: 0, distributed: 0, closing: opening };
  }
  return ledger[name];
}

export function closes(flow: MaterialFlow) {
  return flow.opening + flow.supplied + flow.imported + flow.produced ===
    flow.consumed + flow.sold + flow.spoiled + flow.distributed + flow.closing;
}

const intermediate = new Set(['wood', 'metal', 'devices', 'fuel', 'equipment', 'software', 'freight', 'cement']);
const supplyChain = new Set(['bread', 'flour']);

/** Only new output goes to outside buyers. Stock carried over from prior
 * versions may already have earned a dividend. Keep it for internal use.
 * Flour and bread stay in the domestic food programme. */
export function marketBatches(product: string, output: number, demand: number, access: number): number {
  if (supplyChain.has(product)) return 0;
  const offered = intermediate.has(product) ? .5 : 1;
  return Math.min(output, Math.round(output * Math.min(demand, access) * offered));
}

// Spare energy cannot be warehoused. Medicines require a working cold chain.
// Other retained supplies, including construction cement, are durable here.
export function storageLoss(product: string, remaining: number, powerHours: number) {
  if (product === 'electricity') return remaining;
  if (product === 'medicine') return Math.floor(remaining * (powerHours < 12 ? .15 : .05));
  return 0;
}

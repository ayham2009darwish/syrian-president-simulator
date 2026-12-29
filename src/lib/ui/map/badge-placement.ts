export interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function rectsOverlap(a: RectBox, b: RectBox, pad = 0): boolean {
  return a.left - pad < b.right && a.right + pad > b.left &&
    a.top - pad < b.bottom && a.bottom + pad > b.top;
}

/** Find the nearest free centre by testing the projection and the edges of
 * earlier markers. Fourteen provinces keep this small and deterministic.
 * The caller draws a line to the original projection for displaced badges. */
export function placeBadge(x: number, y: number, width: number, height: number,
  bounds: RectBox, occupied: RectBox[]): RectBox {
  const halfW = Math.ceil(width / 2);
  const halfH = Math.ceil(height / 2);
  const minX = bounds.left + halfW;
  const maxX = bounds.right - halfW;
  const minY = bounds.top + halfH;
  const maxY = bounds.bottom - halfH;
  const xs = new Set([Math.max(minX, Math.min(maxX, Math.round(x)))]);
  const ys = new Set([Math.max(minY, Math.min(maxY, Math.round(y)))]);
  const gap = 3;
  for (const rect of occupied) {
    xs.add(rect.left - halfW - gap).add(rect.right + halfW + gap);
    ys.add(rect.top - halfH - gap).add(rect.bottom + halfH + gap);
  }
  let best: RectBox | undefined;
  let distance = Infinity;
  for (const cx of xs) for (const cy of ys) {
    if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;
    const cost = (cx - x) ** 2 + (cy - y) ** 2;
    if (cost >= distance) continue;
    const candidate = { left: cx - halfW, right: cx + halfW, top: cy - halfH, bottom: cy + halfH };
    if (occupied.some((r) => rectsOverlap(candidate, r, gap))) continue;
    best = candidate;
    distance = cost;
  }
  return best ?? { left: x - halfW, right: x + halfW, top: y - halfH, bottom: y + halfH };
}

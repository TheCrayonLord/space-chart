export interface LabelItem { id: string; x: number; y: number; w: number; importance: number }
export interface PickItem { id: string; x: number; y: number; importance: number }

const H = 15
/** Which labels fit without touching a more important one. Text starts right of its marker. */
export function placeLabels(items: LabelItem[]): Set<string> {
  const kept: LabelItem[] = []
  const out = new Set<string>()
  for (const a of [...items].sort((p, q) => q.importance - p.importance)) {
    if (kept.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && Math.abs(a.y - b.y) < H)) continue
    kept.push(a)
    out.add(a.id)
  }
  return out
}

export function pick(items: PickItem[], x: number, y: number, radiusPx: number): string | null {
  let best: PickItem | null = null, bestD = 0
  for (const i of items) {
    const d = Math.hypot(i.x - x, i.y - y)
    if (!(d <= radiusPx)) continue
    const better = !best || (i.importance > 0.5 !== best.importance > 0.5 ? i.importance > 0.5 : d < bestD)
    if (better) { best = i; bestD = d }
  }
  return best?.id ?? null
}

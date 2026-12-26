import type { SpaceObject } from '../core/types'

const key = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '')

export class Registry {
  private byId = new Map<string, SpaceObject>()
  private kids = new Map<string, SpaceObject[]>()
  private index: { k: string; o: SpaceObject }[] = []

  /** Objects whose id is already present are ignored. */
  add(objects: SpaceObject[]): void {
    for (const o of objects) {
      if (this.byId.has(o.id)) continue
      this.byId.set(o.id, o)
      for (const n of [o.name, ...(o.aliases ?? [])]) this.index.push({ k: key(n), o })
      if (o.parentId) {
        const list = this.kids.get(o.parentId)
        if (list) list.push(o)
        else this.kids.set(o.parentId, [o])
      }
    }
  }
  get(id: string): SpaceObject | undefined { return this.byId.get(id) }
  children(id: string): SpaceObject[] { return this.kids.get(id) ?? [] }
  all(): Iterable<SpaceObject> { return this.byId.values() }

  search(q: string, limit = 30): SpaceObject[] {
    const s = key(q)
    if (!s) return []
    const best = new Map<SpaceObject, number>()
    for (const { k, o } of this.index) {
      const at = k.indexOf(s)
      const byId = key(o.id) === s
      if (at < 0 && !byId) continue
      best.set(o, Math.min(best.get(o) ?? 9, k === s || byId ? 0 : at === 0 ? 1 : 2))
    }
    const hits = [...best].map(([o, r]) => ({ o, r }))
    hits.sort((a, b) => a.r - b.r || b.o.importance - a.o.importance || a.o.name.localeCompare(b.o.name))
    return hits.slice(0, limit).map((h) => h.o)
  }
}

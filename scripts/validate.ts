import { DWARFS, MOONS, PROBES, type SolarData } from '../src/catalog/probes'

export function assertSolar(data: unknown): asserts data is SolarData {
  const d = data as SolarData
  if (!d?.generated || !d.elements || !d.tracks) throw new Error('solar data is incomplete')
  for (const { id } of [...MOONS, ...DWARFS]) {
    const el = d.elements[id]
    if (!el || !Object.values(el).every(Number.isFinite) || !(el.periodDays > 0) || !(el.a > 0)) throw new Error(`bad elements for ${id}`)
  }
  for (const { id } of PROBES) {
    const t = d.tracks[id]
    const ok = t && t.jd.length > 1 && t.pos.length === t.jd.length && t.vel.length === t.jd.length
      && t.jd.every((x, k) => Number.isFinite(x) && (k === 0 || x > t.jd[k - 1]))
      && [...t.pos, ...t.vel].every((v) => v.length === 3 && v.every(Number.isFinite))
    if (!ok) throw new Error(`bad track for ${id}`)
  }
}

export function assertSatellites(rows: unknown): void {
  if (!Array.isArray(rows) || rows.length < 10000) throw new Error('satellite list is too short to trust')
  if (!rows.some((r) => r.NORAD_CAT_ID === 25544)) throw new Error('satellite list has no ISS')
}

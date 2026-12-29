import { norm } from './frames'
import { bodyAxes } from './orientation'
import type { Vec3 } from './types'

export interface Place { lat: number; lon: number }
export interface Pass { start: Date; peak: Date; end: Date; maxUp: number; from: string; to: string; /** Dark sky, satellite in sunlight. */ lit: boolean }
export type Passes = { kind: 'passes'; passes: Pass[] } | { kind: 'always' | 'never' | 'nodata' }

const DEG = 180 / Math.PI
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Lowest height in the sky that counts: below this, hills and buildings usually hide a satellite. */
const LOW = 10
const STEP = 30000, SPAN = 3 * 86400000, MOST = 5

/** The point on Earth right below, from an Earth-centred position. */
export function groundPoint(p: Vec3, t: Date): Place {
  const { x, y, z } = bodyAxes('earth', t)!
  return { lat: Math.asin(dot(p, y) / norm(p)) * DEG, lon: Math.atan2(-dot(p, z), dot(p, x)) * DEG }
}
/** Height above the horizon and compass direction, in degrees. */
export function lookFrom(place: Place, p: Vec3, t: Date): { up: number; az: number } {
  const { x, y, z } = bodyAxes('earth', t)!
  const la = place.lat / DEG, lo = place.lon / DEG, a = 6378.137, e2 = 0.00669438
  const n = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2)
  // Earth-fixed axes: x to the zero meridian, e to 90° east, y north.
  const d = [dot(p, x) - n * Math.cos(la) * Math.cos(lo), -dot(p, z) - n * Math.cos(la) * Math.sin(lo), dot(p, y) - n * (1 - e2) * Math.sin(la)]
  const flat = d[0] * Math.cos(lo) + d[1] * Math.sin(lo)
  const east = -d[0] * Math.sin(lo) + d[1] * Math.cos(lo), north = d[2] * Math.cos(la) - flat * Math.sin(la), up = flat * Math.cos(la) + d[2] * Math.sin(la)
  return { up: Math.atan2(up, Math.hypot(east, north)) * DEG, az: (Math.atan2(east, north) * DEG + 360) % 360 }
}
/** Whether the Sun reaches a satellite, or Earth is in the way. `sun` points from Earth to the Sun. */
export function inSunlight(p: Vec3, sun: Vec3): boolean {
  const along = dot(p, sun) / norm(sun)
  return along > 0 || Math.sqrt(Math.max(0, norm(p) ** 2 - along ** 2)) > 6378
}
export const compass = (az: number) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(az / 45) % 8]

export function nextPasses(at: (t: Date) => Vec3 | null, place: Place, from: Date, sunAt?: (t: Date) => Vec3, most = MOST, span = SPAN): Passes {
  const look = (ms: number) => { const t = new Date(ms), p = at(t); return p && lookFrom(place, p, t) }
  const edge = (a: number, b: number) => {
    const wasUp = look(a)!.up > LOW
    while (b - a > 500) { const m = (a + b) / 2; if ((look(m)?.up ?? -90) > LOW === wasUp) a = m; else b = m }
    return b
  }
  const first = look(+from)
  if (!first) return { kind: 'nodata' }
  const passes: Pass[] = []
  let began: number | null = first.up > LOW ? +from : null, best = first.up, bestAt = +from, t = +from, wentDown = false
  while (t < +from + span && passes.length < most) {
    const next = t + STEP, l = look(next)
    if (!l) break
    if (l.up > LOW && began === null) { began = edge(t, next); best = -90 }
    if (began !== null && l.up > best) { best = l.up; bestAt = next }
    if (l.up <= LOW && began !== null) {
      wentDown = true
      const end = edge(t, next)
      let a = Math.max(began, bestAt - STEP), b = Math.min(end, bestAt + STEP)
      while (b - a > 500) { const m = (b - a) / 3; if (look(a + m)!.up > look(b - m)!.up) b -= m; else a += m }
      const peak = (a + b) / 2, when = new Date(peak)
      passes.push({
        start: new Date(began), peak: when, end: new Date(end), maxUp: look(peak)!.up, from: compass(look(began)!.az), to: compass(look(end)!.az),
        lit: !!sunAt && lookFrom(place, sunAt(when), when).up < -6 && inSunlight(at(when)!, sunAt(when)),
      })
      began = null
    }
    t = next
  }
  if (passes.length) return { kind: 'passes', passes }
  return { kind: began !== null && !wentDown ? 'always' : 'never' }
}

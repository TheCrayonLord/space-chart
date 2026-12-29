import * as THREE from 'three'
import { samplePosition } from '../catalog/probes'
import { toRender, type View } from '../core/camera'
import { norm, sub } from '../core/frames'
import { jdToDate } from '../core/kepler'
import type { SpaceObject, Vec3 } from '../core/types'

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const DAY = 86400000

/** A route with the part already flown drawn brighter. */
class Route {
  readonly group = new THREE.Group()
  readonly sizeKm: number
  private ms: number[]
  private all: THREE.Line
  private done: THREE.Line
  private raw: Float32Array
  private tip = 0
  constructor(ms: number[], path: Vec3[], color: string) {
    this.ms = ms
    this.sizeKm = Math.max(...path.map(norm))
    this.raw = new Float32Array(path.flatMap((p) => p.map((q) => q / this.sizeKm)))
    const line = (a: Float32Array) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(a, 3))
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, depthWrite: false }))
      l.frustumCulled = false
      this.group.add(l)
      return l
    }
    this.all = line(this.raw); this.done = line(this.raw.slice())
  }
  place(origin: Vec3, v: View, t: Date, at: Vec3 | null, strength: number, spanMs = Infinity) {
    this.group.visible = strength > 0.01
    if (!this.group.visible) return
    this.group.position.set(...toRender(origin, v))
    this.group.scale.setScalar(this.sizeKm / v.distanceKm)
    const { ms } = this, find = (x: number) => { let lo = 0, hi = ms.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ms[m] <= x) lo = m + 1; else hi = m } return lo }
    const first = spanMs === Infinity ? 0 : find(+t - spanMs), last = spanMs === Infinity ? ms.length : find(+t + spanMs), n = find(+t)
    this.all.geometry.setDrawRange(first, last - first)
    // The bright line ends exactly at the spacecraft, not at the last sample before it.
    const a = this.done.geometry.attributes.position as THREE.BufferAttribute, buf = a.array as Float32Array
    if (this.tip * 3 < buf.length) buf.set(this.raw.subarray(this.tip * 3, this.tip * 3 + 3), this.tip * 3)
    const extra = at && n > 0 && n < ms.length
    if (extra) buf.set(at.map((q) => q / this.sizeKm), n * 3)
    this.tip = n
    a.needsUpdate = true
    this.done.geometry.setDrawRange(first, Math.max(0, n - first + (extra ? 1 : 0)))
    ;(this.all.material as THREE.LineBasicMaterial).opacity = 0.4 * strength
    ;(this.done.material as THREE.LineBasicMaterial).opacity = 0.95 * strength
  }
  dispose() { for (const l of [this.all, this.done]) { l.geometry.dispose(); (l.material as THREE.Material).dispose() } }
}

/** A spacecraft's whole trip: around the Sun from afar, and past each planet from close by. */
export class JourneyLines {
  readonly group = new THREE.Group()
  private o: SpaceObject
  private main: Route
  private near: { route: Route; planet: SpaceObject; from: number; to: number }[]
  constructor(o: SpaceObject, get: (id: string) => SpaceObject | undefined) {
    this.o = o
    const { track, near } = o.journey!, { jd } = track, per = Math.max(4, Math.min(32, Math.ceil(7000 / jd.length)))
    const times = (from: number, to: number) => {
      const out: number[] = []
      for (let k = 0; k < jd.length - 1; k++) for (let n = 0; n < per; n++) { const x = jd[k] + ((jd[k + 1] - jd[k]) * n) / per; if (x >= from && x <= to) out.push(x) }
      return out
    }
    const all = times(-Infinity, Infinity)
    this.main = new Route(all.map((x) => +jdToDate(x)), all.map((x) => samplePosition(track, jdToDate(x))!), o.color!)
    this.near = near.flatMap((n) => {
      const planet = get(n.body)
      if (!planet) return []
      const ts = times(n.from, n.to)
      const rel = ts.map((x) => { const d = jdToDate(x); return sub(samplePosition(track, d)!, planet.position(d)!) })
      return ts.length > 1 ? [{ route: new Route(ts.map((x) => +jdToDate(x)), rel, o.color!), planet, from: +jdToDate(n.from), to: +jdToDate(n.to) }] : []
    })
    this.group.add(this.main.group, ...this.near.map((n) => n.route.group))
  }
  place(v: View, t: Date) {
    const p = this.o.position(t)
    // The big route is too coarse for the graphics card close up, so it fades as the planet-sized ones appear.
    this.main.place([0, 0, 0], v, t, p, clamp01((v.distanceKm / this.main.sizeKm - 0.0003) / 0.002))
    for (const n of this.near) {
      const c = n.planet.position(t), on = c && +t >= n.from && +t <= n.to && norm(sub(v.focus, c)) < n.route.sizeKm * 1.5
      n.route.place(c ?? [0, 0, 0], v, t, p && c && sub(p, c), on ? clamp01(2 - v.distanceKm / (n.route.sizeKm * 3)) : 0, n.to - n.from > 60 * DAY ? 54 * DAY : undefined)
    }
  }
  dispose() { this.main.dispose(); this.near.forEach((n) => n.route.dispose()) }
}

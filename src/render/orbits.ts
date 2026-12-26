import * as THREE from 'three'
import type { View } from '../core/camera'
import { toRender } from '../core/camera'
import { norm, sub } from '../core/frames'
import { conicToVec, dateToJd, elementsToVec } from '../core/kepler'
import type { SpaceObject, Vec3 } from '../core/types'
import { AU_KM } from '../core/units'

const N = 256, DAY = 86400000

/** The path of an object relative to its parent. */
export function orbitPath(o: SpaceObject, parent: SpaceObject, t: Date): Vec3[] {
  const out: Vec3[] = []
  if (o.elements) {
    const el = o.elements
    // Even steps in eccentric anomaly keep stretched orbits smooth.
    for (let k = 0; k <= N; k++) {
      const E = (2 * Math.PI * k) / N
      out.push(elementsToVec({ ...el, ma: ((E - el.e * Math.sin(E)) * 180) / Math.PI, epochJd: dateToJd(t) }, t))
    }
    return out
  }
  if (o.conic) {
    const c = o.conic
    const at = (days: number) => out.push(conicToVec(c, new Date((c.tp + days - 2440587.5) * DAY - 69184)))
    if (c.e < 1 && o.orbitPeriodDays) {
      for (let k = 0; k <= N; k++) { const E = (2 * Math.PI * k) / N; at((o.orbitPeriodDays * (E - c.e * Math.sin(E))) / (2 * Math.PI)) }
    } else for (let k = -N / 2; k <= N / 2; k++) at(Math.sign(k) * (Math.abs(k) / 8) ** 3 * 0.9)
    return out
  }
  const span = o.kind === 'probe' ? 730 * DAY : (o.orbitPeriodDays ?? 0) * DAY
  if (!span) return out
  for (let k = 0; k <= N; k++) {
    const at = new Date(+t + (k / N - 0.5) * span)
    const p = o.position(at), c = parent.position(at)
    if (p && c) out.push(sub(p, c))
  }
  return out
}

export class OrbitLine {
  readonly line: THREE.Line
  readonly sizeKm: number
  private made: number
  private keepMs: number
  private parent: SpaceObject

  constructor(o: SpaceObject, parent: SpaceObject, t: Date) {
    this.parent = parent
    const path = orbitPath(o, parent, t)
    const sizes = path.map(norm)
    this.sizeKm = path.length ? Math.max(...sizes) : 0
    const unit = this.sizeKm || AU_KM
    const pos = new Float32Array(path.length * 3)
    path.forEach((p, k) => pos.set([p[0] / unit, p[1] / unit, p[2] / unit], k * 3))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: o.color ?? '#88a', transparent: true, depthWrite: false }))
    this.line.frustumCulled = false
    this.made = +t
    this.keepMs = o.elements || o.conic ? Infinity : ((o.orbitPeriodDays ?? 365) * DAY) / 40
  }
  stale(t: Date) { return Math.abs(+t - this.made) > this.keepMs }
  place(v: View, t: Date, focalPx: number, strong: boolean) {
    const c = this.parent.position(t)
    const px = (this.sizeKm / v.distanceKm) * focalPx
    // Lines are made of straight pieces, so hide them when we are close enough to notice.
    const near = Math.min(1, Math.max(0, (v.distanceKm / this.sizeKm - 0.004) / 0.03))
    const opacity = (strong ? 0.85 : 0.32) * near * Math.min(1, Math.max(0, (px - 12) / 30))
    this.line.visible = !!c && this.sizeKm > 0 && opacity > 0.01
    if (!c || !this.line.visible) return
    this.line.position.set(...toRender(c, v))
    this.line.scale.setScalar(this.sizeKm / v.distanceKm)
    ;(this.line.material as THREE.LineBasicMaterial).opacity = opacity
  }
  dispose() { this.line.geometry.dispose(); (this.line.material as THREE.Material).dispose() }
}

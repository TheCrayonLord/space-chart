import { add, norm, sub } from './frames'
import type { Vec3 } from './types'

/** The camera circles `focus` at `distanceKm`. Yaw and pitch are radians; ecliptic north is up. */
export interface View { focus: Vec3; distanceKm: number; yaw: number; pitch: number }
export const MAX_KM = 1e24

const direction = (v: View): Vec3 => [Math.cos(v.pitch) * Math.cos(v.yaw), Math.cos(v.pitch) * Math.sin(v.yaw), Math.sin(v.pitch)]

export function cameraPosition(v: View): Vec3 {
  const d = direction(v)
  return add(v.focus, [d[0] * v.distanceKm, d[1] * v.distanceKm, d[2] * v.distanceKm])
}

/** Position for the graphics card: camera at the origin, one unit = distance to the focus. Subtracting the focus first keeps precision. */
export function toRender(p: Vec3, v: View): Vec3 {
  const d = direction(v)
  return [(p[0] - v.focus[0]) / v.distanceKm - d[0], (p[1] - v.focus[1]) / v.distanceKm - d[1], (p[2] - v.focus[2]) / v.distanceKm - d[2]]
}

export const kmPerPixel = (v: View, fovDeg: number, heightPx: number): number =>
  (2 * v.distanceKm * Math.tan((fovDeg * Math.PI) / 360)) / heightPx

export const zoom = (v: View, factor: number, minKm: number): View =>
  ({ ...v, distanceKm: Math.min(MAX_KM, Math.max(minKm, v.distanceKm * factor)) })

const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }

export function flight(from: View, to: View): (s: number) => View {
  const gap = sub(to.focus, from.focus)
  const far = Math.max(from.distanceKm, to.distanceKm, Math.min(MAX_KM, norm(gap) * 0.75))
  const [l0, lf, l1] = [from.distanceKm, far, to.distanceKm].map(Math.log)
  const turn = ((((to.yaw - from.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
  return (s) => {
    if (s <= 0) return from
    if (s >= 1) return to
    const w = ease((s - 0.3) / 0.4)
    const focus: Vec3 = s < 0.5
      ? [from.focus[0] + gap[0] * w, from.focus[1] + gap[1] * w, from.focus[2] + gap[2] * w]
      : [to.focus[0] - gap[0] * (1 - w), to.focus[1] - gap[1] * (1 - w), to.focus[2] - gap[2] * (1 - w)]
    const l = s < 0.5 ? l0 + (lf - l0) * ease(s / 0.45) : l1 + (lf - l1) * ease((1 - s) / 0.45)
    const e = ease(s)
    return { focus, distanceKm: Math.exp(l), yaw: from.yaw + turn * e, pitch: from.pitch + (to.pitch - from.pitch) * e }
  }
}

import type { Elements, Vec3 } from './types'

const RAD = Math.PI / 180
/** Dynamical time runs about 69 s ahead of UTC, which is what JPL epochs use. */
export const dateToJd = (t: Date) => (t.getTime() + 69184) / 86400000 + 2440587.5
export const jdToDate = (jd: number) => new Date((jd - 2440587.5) * 86400000 - 69184)

function eccentricAnomaly(e: number, maDeg: number): number {
  const m = ((((maDeg % 360) + 360) % 360)) * RAD
  let x = e > 0.8 ? Math.PI : m
  for (let k = 0; k < 60; k++) {
    const d = (x - e * Math.sin(x) - m) / (1 - e * Math.cos(x))
    x -= d
    if (Math.abs(d) < 1e-14) break
  }
  return x
}

export function trueAnomaly(e: number, maDeg: number): number {
  const x = eccentricAnomaly(e, maDeg)
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(x / 2), Math.sqrt(1 - e) * Math.cos(x / 2)) / RAD
}

export function elementsToVec(el: Elements, t: Date): Vec3 {
  const x = eccentricAnomaly(el.e, el.ma + (360 * (dateToJd(t) - el.epochJd)) / el.periodDays)
  return orient(el.a * (Math.cos(x) - el.e), el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(x), el)
}

const GM_SUN = 1.32712440018e11 // km³/s²
export interface Conic { q: number; e: number; i: number; om: number; w: number; tp: number }
export const conicPeriodDays = (c: Conic) => (c.e < 1 ? (2 * Math.PI * Math.sqrt((c.q / (1 - c.e)) ** 3 / GM_SUN)) / 86400 : Infinity)

/** Sun orbit from closest approach (km) and its date; also handles paths that never return (e > 1). */
export function conicToVec(c: Conic, t: Date): Vec3 {
  const dt = (dateToJd(t) - c.tp) * 86400
  if (c.e < 1) {
    const a = c.q / (1 - c.e)
    const x = eccentricAnomaly(c.e, (Math.sqrt(GM_SUN / a ** 3) * dt) / RAD)
    return orient(a * (Math.cos(x) - c.e), a * Math.sqrt(1 - c.e * c.e) * Math.sin(x), c)
  }
  const e = Math.max(c.e, 1 + 1e-9)
  const a = c.q / (e - 1)
  const m = Math.sqrt(GM_SUN / a ** 3) * dt
  let h = Math.asinh(m / e)
  for (let k = 0; k < 80; k++) {
    const d = (e * Math.sinh(h) - h - m) / (e * Math.cosh(h) - 1)
    h -= d
    if (Math.abs(d) < 1e-13) break
  }
  return orient(a * (e - Math.cosh(h)), a * Math.sqrt(e * e - 1) * Math.sinh(h), c)
}

function orient(px: number, py: number, el: { i: number; om: number; w: number }): Vec3 {
  const [co, so] = [Math.cos(el.om * RAD), Math.sin(el.om * RAD)]
  const [cw, sw] = [Math.cos(el.w * RAD), Math.sin(el.w * RAD)]
  const [ci, si] = [Math.cos(el.i * RAD), Math.sin(el.i * RAD)]
  return [
    px * (co * cw - so * sw * ci) - py * (co * sw + so * cw * ci),
    px * (so * cw + co * sw * ci) - py * (so * sw - co * cw * ci),
    px * sw * si + py * cw * si,
  ]
}

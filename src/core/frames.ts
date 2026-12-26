import type { Vec3 } from './types'

const RAD = Math.PI / 180
const COS_OB = Math.cos(23.4392911 * RAD)
const SIN_OB = Math.sin(23.4392911 * RAD)

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
export const norm = (a: Vec3): number => Math.hypot(a[0], a[1], a[2])

export const equatorialToEcliptic = (v: Vec3): Vec3 =>
  [v[0], v[1] * COS_OB + v[2] * SIN_OB, v[2] * COS_OB - v[1] * SIN_OB]

export function raDecToEcliptic(raDeg: number, decDeg: number, distKm: number): Vec3 {
  const ra = raDeg * RAD, dec = decDeg * RAD
  return equatorialToEcliptic([
    distKm * Math.cos(dec) * Math.cos(ra), distKm * Math.cos(dec) * Math.sin(ra), distKm * Math.sin(dec),
  ])
}

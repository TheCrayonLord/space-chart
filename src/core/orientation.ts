import { Body, RotationAxis, Rotation_EQD_EQJ, SiderealTime } from 'astronomy-engine'
import { equatorialToEcliptic } from './frames'
import type { Vec3 } from './types'

const AXIS: Record<string, Body> = {
  sun: Body.Sun, mercury: Body.Mercury, venus: Body.Venus, moon: Body.Moon, mars: Body.Mars,
  jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune, pluto: Body.Pluto,
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** x points at the zero meridian on the equator, y at the north pole, z at 90° west. Null when we have no rotation data. */
export function bodyAxes(id: string, t: Date): { x: Vec3; y: Vec3; z: Vec3 } | null {
  let x: Vec3, y: Vec3
  if (id === 'earth') {
    // Sidereal time, because the general formula jumps by half a turn around the year 2000 for Earth.
    const m = Rotation_EQD_EQJ(t).rot, a = (SiderealTime(t) * Math.PI) / 12
    const turn = (v: Vec3): Vec3 => equatorialToEcliptic([0, 1, 2].map((k) => m[0][k] * v[0] + m[1][k] * v[1] + m[2][k] * v[2]) as Vec3)
    x = turn([Math.cos(a), Math.sin(a), 0]); y = turn([0, 0, 1])
  } else {
    const body = AXIS[id]
    if (!body) return null
    const a = RotationAxis(body, t)
    const ra = (a.ra * Math.PI) / 12, w = (a.spin * Math.PI) / 180
    const n: Vec3 = [a.north.x, a.north.y, a.north.z], q: Vec3 = [-Math.sin(ra), Math.cos(ra), 0], m = cross(n, q)
    x = equatorialToEcliptic([0, 1, 2].map((k) => q[k] * Math.cos(w) + m[k] * Math.sin(w)) as Vec3); y = equatorialToEcliptic(n)
  }
  return { x, y, z: cross(x, y) }
}

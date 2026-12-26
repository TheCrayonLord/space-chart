import { raDecToEcliptic } from '../core/frames'
import type { Vec3 } from '../core/types'
import { LY_KM } from '../core/units'
import { Cloud } from './points'

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n] }

/** A picture of a spiral galaxy: `n` dots in light-years around its centre. An illustration, not measured stars. */
export function spiralCloud(id: string, spanLy: number, north: Vec3, towards: Vec3, n: number, seed: number): Cloud {
  let s = seed
  const rnd = () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9; return ((s ^ (s >>> 13)) >>> 0) / 2 ** 32 }
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd())
  const z = unit(north), y = unit(cross(z, towards)), x = cross(y, z)
  const R = spanLy / 2, pos = new Float32Array(n * 3), colors: string[] = [], sizes: number[] = []
  for (let k = 0; k < n; k++) {
    let a: number, r: number, h: number
    if (k < n * 0.22) { r = Math.abs(gauss()) * R * 0.13; a = rnd() * 2 * Math.PI; h = gauss() * R * 0.045; colors.push('#ffdcae') } else {
      r = R * (0.12 + 0.88 * Math.sqrt(rnd()) * (0.75 + 0.25 * rnd()))
      const arm = Math.floor(rnd() * 4) * (Math.PI / 2)
      a = arm + Math.log(r / (R * 0.1)) * 3.6 + gauss() * (rnd() < 0.7 ? 0.17 : 0.8)
      h = gauss() * R * 0.012
      colors.push(rnd() < 0.08 ? '#ff9fb8' : rnd() < 0.5 ? '#a9c0ff' : '#e6e6ff')
    }
    const [c, d] = [r * Math.cos(a), r * Math.sin(a)]
    pos.set([0, 1, 2].map((i) => x[i] * c + y[i] * d + z[i] * h), k * 3)
    sizes.push(1 + rnd() * 1.3)
  }
  return new Cloud(Array(n).fill(id), LY_KM, pos, colors, sizes)
}

/** Our own galaxy, tilted the way it really is (galactic north pole at RA 192.86°, Dec 27.13°). */
export function milkyWayCloud(centre: Vec3): Cloud {
  return spiralCloud('milky-way', 87400, MILKY_NORTH, unit(centre), 26000, 7)
}
/** Which way each spiral faces: roughly towards us, with an invented tilt. */
export const spiralNorth = (at: Vec3, tilt: number): Vec3 => {
  const back = unit([-at[0], -at[1], -at[2]]), side = unit(cross(back, [0.3, 0.2, 1]))
  return unit([0, 1, 2].map((k) => back[k] * Math.cos(tilt) + side[k] * Math.sin(tilt)) as Vec3)
}
export const MILKY_NORTH: Vec3 = raDecToEcliptic(192.859, 27.128, 1)

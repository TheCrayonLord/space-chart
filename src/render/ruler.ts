import type { Vec3 } from '../core/types'

/** Trims a line, given as [right, up, forward], to the part in front of the camera. */
export function clipSegment(a: Vec3, b: Vec3, near: number): [Vec3, Vec3] | null {
  if (a[2] < near && b[2] < near) return null
  const cut = (p: Vec3, q: Vec3): Vec3 => {
    if (p[2] >= near) return p
    const s = (near - p[2]) / (q[2] - p[2])
    return [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, near]
  }
  return [cut(a, b), cut(b, a)]
}

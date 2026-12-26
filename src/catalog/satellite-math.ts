import { Rotation_EQD_EQJ } from 'astronomy-engine'
import { json2satrec, propagate, type OMMJsonObject, type SatRec } from 'satellite.js'
import { equatorialToEcliptic } from '../core/frames'
import type { Vec3 } from '../core/types'

export interface OmmRecord {
  OBJECT_NAME: string; OBJECT_ID: string; EPOCH: string; NORAD_CAT_ID: number
  MEAN_MOTION: number; ECCENTRICITY: number; INCLINATION: number; RA_OF_ASC_NODE: number; ARG_OF_PERICENTER: number; MEAN_ANOMALY: number
  BSTAR: number; MEAN_MOTION_DOT: number; MEAN_MOTION_DDOT: number
}
export const MAX_AGE_MS = 7 * 86400000
export const epochMs = (r: OmmRecord) => Date.parse(r.EPOCH.endsWith('Z') ? r.EPOCH : r.EPOCH + 'Z')

export const toSatrec = (r: OmmRecord): SatRec =>
  json2satrec({ ...r, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U', ELEMENT_SET_NO: 999, REV_AT_EPOCH: 0 } as unknown as OMMJsonObject)

/** Turns "equator of date" coordinates into our ecliptic J2000 frame. */
export function frameFor(t: Date): (x: number, y: number, z: number) => Vec3 {
  const m = Rotation_EQD_EQJ(t).rot
  return (x, y, z) => equatorialToEcliptic([
    m[0][0] * x + m[1][0] * y + m[2][0] * z, m[0][1] * x + m[1][1] * y + m[2][1] * z, m[0][2] * x + m[1][2] * y + m[2][2] * z,
  ])
}

export function propagateTo(rec: SatRec, epoch: number, t: Date, frame: (x: number, y: number, z: number) => Vec3): Vec3 | null {
  if (!(Math.abs(t.getTime() - epoch) <= MAX_AGE_MS)) return null
  const p = propagate(rec, t)?.position
  if (!p || typeof p === 'boolean' || !Number.isFinite(p.x) || Math.hypot(p.x, p.y, p.z) < 6300) return null
  return frame(p.x, p.y, p.z)
}

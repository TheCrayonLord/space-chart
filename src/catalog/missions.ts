import type { SpaceObject, Vec3 } from '../core/types'
import { samplePosition, type Track } from './probes'

/** A stretch of a journey close to a planet. Dates are Julian days. */
export interface Near { body: string; from: number; to: number; /** Closest approach. */ at: number; km: number }
export interface Mission { jd: number[]; /** x, y, z, x, y, z… in km */ pos: number[]; /** km/s */ vel: number[]; near: Near[] }
export interface MissionData { generated: string; missions: Record<string, Mission> }

export function toTrack(m: Mission): Track {
  const three = (a: number[]) => m.jd.map((_, k): Vec3 => [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]])
  return { jd: m.jd, pos: three(m.pos), vel: three(m.vel) }
}

/** Gives spacecraft their whole journey, from launch. */
export function addMissions(data: MissionData, get: (id: string) => SpaceObject | undefined) {
  for (const [id, m] of Object.entries(data.missions)) {
    const o = get(id)
    if (!o) continue
    const track = toTrack(m), recent = o.position
    o.journey = { track, near: m.near }
    o.position = (t) => samplePosition(track, t) ?? recent(t)
    o.routeDate = data.generated
  }
}

import type { SatType } from '../catalog/satellite-groups'

export type Vec3 = [number, number, number]
export type Kind =
  | 'star' | 'planet' | 'dwarf' | 'moon' | 'station' | 'satellite' | 'probe' | 'exoplanet' | 'asteroid' | 'comet' | 'exomoon' | 'galaxy' | 'extragalactic'

export interface Source { title: string; url: string; /** YYYY-MM-DD */ accessed: string }
export interface Fact { label: string; value: string }

export interface SpaceObject {
  id: string
  name: string
  aliases?: string[]
  kind: Kind
  parentId?: string
  radiusKm?: number
  /** 0..1, decides which labels win. Above 0.5 counts as notable. */
  importance: number
  /** Sun-centred ecliptic J2000 km. null means there is no data for that time. */
  position(t: Date): Vec3 | null
  /** Satellites only: position measured from Earth's centre. */
  aroundEarth?: (t: Date) => Vec3 | null
  /** Satellites only: what it is for. */
  satType?: SatType
  orbitPeriodDays?: number
  /** Radius that frames the object nicely when it has no known size (km). */
  viewKm?: number
  /** Full width of something spread out, such as a galaxy (km). */
  spanKm?: number
  color?: string
  /** Orbit shape, when known in closed form, for drawing smooth paths. */
  elements?: Elements
  conic?: { q: number; e: number; i: number; om: number; w: number; tp: number }
  /** Spacecraft: the whole trip from launch, and when it was near a planet. */
  journey?: { track: { jd: number[]; pos: Vec3[]; vel: Vec3[] }; near: { body: string; from: number; to: number; at: number; km: number }[] }
  /** When that trip was downloaded, because plans change. */
  routeDate?: string
  magnitude?: number
  accuracyNote?: string
  status?: string
  facts: Fact[]
  sources: Source[]
}

/** km and degrees, relative to the parent body, ecliptic J2000. */
export interface Elements {
  a: number; e: number; i: number; om: number; w: number; ma: number; epochJd: number; periodDays: number
}

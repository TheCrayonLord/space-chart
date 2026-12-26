import { Body, GeoMoon, HelioVector } from 'astronomy-engine'
import { AU_KM } from '../core/units'
import { add, equatorialToEcliptic } from '../core/frames'
import type { SpaceObject, Vec3 } from '../core/types'

const toKm = (v: { x: number; y: number; z: number }): Vec3 =>
  equatorialToEcliptic([v.x * AU_KM, v.y * AU_KM, v.z * AU_KM])

export const helio = (body: Body, t: Date): Vec3 => toKm(HelioVector(body, t))

const ENGINE = {
  title: 'Positions: Astronomy Engine', url: 'https://github.com/cosinekitty/astronomy', accessed: '2026-12-26',
}

/** id, name, body, mean radius km, orbit days, importance, colour */
const ROWS: [string, string, Body, number, number, number, string][] = [
  ['mercury', 'Mercury', Body.Mercury, 2439.4, 87.969, 0.9, '#a59d94'],
  ['venus', 'Venus', Body.Venus, 6051.8, 224.701, 0.92, '#e3c98f'],
  ['earth', 'Earth', Body.Earth, 6371.0084, 365.256, 0.99, '#4f8fe0'],
  ['mars', 'Mars', Body.Mars, 3389.5, 686.98, 0.95, '#d0704a'],
  ['jupiter', 'Jupiter', Body.Jupiter, 69911, 4332.589, 0.97, '#d9b48f'],
  ['saturn', 'Saturn', Body.Saturn, 58232, 10759.22, 0.96, '#e6d3a0'],
  ['uranus', 'Uranus', Body.Uranus, 25362, 30685.4, 0.91, '#9fd8dd'],
  ['neptune', 'Neptune', Body.Neptune, 24622, 60189, 0.91, '#5b7ee0'],
  ['pluto', 'Pluto', Body.Pluto, 1188.3, 90560, 0.8, '#cdb39a'],
]

export function coreSolarObjects(): SpaceObject[] {
  const sun: SpaceObject = {
    id: 'sun', name: 'Sun', kind: 'star', radiusKm: 695700, importance: 1, color: '#ffd27a',
    position: () => [0, 0, 0], facts: [], sources: [],
  }
  const planets = ROWS.map(([id, name, body, radiusKm, orbitPeriodDays, importance, color]): SpaceObject => ({
    id, name, kind: id === 'pluto' ? 'dwarf' : 'planet', parentId: 'sun', radiusKm, orbitPeriodDays, importance, color,
    position: (t) => helio(body, t), facts: [], sources: [ENGINE],
  }))
  const moon: SpaceObject = {
    id: 'moon', name: 'Moon', kind: 'moon', parentId: 'earth', radiusKm: 1737.4, orbitPeriodDays: 27.3217,
    importance: 0.88, color: '#c9c7c2',
    position: (t) => add(helio(Body.Earth, t), toKm(GeoMoon(t))), facts: [], sources: [ENGINE],
  }
  return [sun, ...planets, moon]
}

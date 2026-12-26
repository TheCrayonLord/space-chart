import { conicPeriodDays, conicToVec } from '../core/kepler'
import type { Fact, SpaceObject } from '../core/types'
import { AU_KM, formatNumber } from '../core/units'

export interface SmallBody { id: string; name: string; group: string; q: number; e: number; i: number; om: number; w: number; tp: number; km?: number; H?: number; spin?: number; pdes?: string }

const GROUPS: Record<string, string> = {
  IMB: 'Asteroid, inner main belt', MBA: 'Asteroid, main belt', OMB: 'Asteroid, outer main belt', TJN: "Asteroid sharing Jupiter's orbit",
  TNO: 'Icy body beyond Neptune', CEN: 'Icy body among the giant planets', ATE: 'Near-Earth asteroid', APO: 'Near-Earth asteroid',
  AMO: 'Near-Earth asteroid', IEO: 'Near-Earth asteroid', comet: 'Comet', interstellar: 'Visitor from another star system',
}
export const groupName = (g: string) => GROUPS[g] ?? 'Asteroid'

export function smallBodyObjects(data: { accessed: string; bodies: SmallBody[] }): SpaceObject[] {
  return data.bodies.map((b): SpaceObject => {
    const c = { q: b.q * AU_KM, e: b.e, i: b.i, om: b.om, w: b.w, tp: b.tp }
    const days = conicPeriodDays(c)
    const famous = b.group === 'interstellar' || /^(Vesta|Pallas|Hygiea|Bennu|Apophis|Eros|Ryugu|Sedna|Quaoar|Gonggong|Orcus|Arrokoth|Didymos|Itokawa|Psyche|1P\/Halley|67P\/.*|2P\/Encke)$/.test(b.name)
    return {
      id: b.id, name: b.name, aliases: b.pdes ? [`${b.pdes} ${b.name}`] : undefined, kind: b.group === 'comet' || b.group === 'interstellar' ? 'comet' : 'asteroid',
      parentId: 'sun', radiusKm: b.km ? b.km / 2 : undefined, viewKm: 20, importance: famous ? 0.45 : 0.1,
      color: b.group === 'comet' ? '#9fe0ff' : b.group === 'interstellar' ? '#ff9ad5' : '#b8a68c',
      orbitPeriodDays: Number.isFinite(days) ? days : undefined, position: (t) => conicToVec(c, t), conic: c,
      accuracyNote: 'Position is calculated from a single orbit and is approximate, most of all far from today.',
      get facts(): Fact[] {
        return [
          { label: 'Type', value: groupName(b.group) },
          { label: 'Closest to the Sun', value: `${formatNumber(b.q)} AU` },
          ...(b.e < 1 ? [{ label: 'Farthest from the Sun', value: `${formatNumber((b.q * (1 + b.e)) / (1 - b.e))} AU` }] : [{ label: 'Orbit', value: 'Passing through once, never returning' }]),
          ...(b.spin ? [{ label: 'Spins once every', value: `${formatNumber(b.spin)} hours` }] : []),
        ]
      },
      get sources() {
        return [{ title: 'NASA JPL Small-Body Database', url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(b.pdes ?? b.id.slice(3).replace(/-/g, ' ').toUpperCase())}`, accessed: data.accessed }]
      },
    }
  })
}

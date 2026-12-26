import { add } from '../core/frames'
import { dateToJd, elementsToVec } from '../core/kepler'
import type { Elements, SpaceObject, Vec3 } from '../core/types'
import type { Registry } from './registry'

export interface Track { jd: number[]; pos: Vec3[]; vel: Vec3[] }
export interface SolarData { generated: string; elements: Record<string, Elements>; tracks: Record<string, Track> }

interface MoonRow { id: string; name: string; command: string; parentId: string; center: string; radiusKm?: number; importance: number; color: string }
const m = (id: string, command: string, parentId: string, center: string, radiusKm: number, importance: number, color = '#b9b4ab'): MoonRow =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), command, parentId, center, radiusKm, importance, color })

export const MOONS: MoonRow[] = [
  m('phobos', '401', 'mars', '500@499', 11.08, 0.55), m('deimos', '402', 'mars', '500@499', 6.2, 0.54),
  m('io', '501', 'jupiter', '500@599', 1821.49, 0.7, '#e2cf6b'), m('europa', '502', 'jupiter', '500@599', 1560.8, 0.72, '#d8cdb8'),
  m('ganymede', '503', 'jupiter', '500@599', 2631.2, 0.71, '#a79c8d'), m('callisto', '504', 'jupiter', '500@599', 2410.3, 0.69, '#7f766b'),
  m('mimas', '601', 'saturn', '500@699', 198.2, 0.57), m('enceladus', '602', 'saturn', '500@699', 252.1, 0.66, '#eef3f6'),
  m('tethys', '603', 'saturn', '500@699', 531.1, 0.58), m('dione', '604', 'saturn', '500@699', 561.4, 0.59),
  m('rhea', '605', 'saturn', '500@699', 763.5, 0.6), m('titan', '606', 'saturn', '500@699', 2574.76, 0.72, '#d9a451'),
  m('iapetus', '608', 'saturn', '500@699', 734.3, 0.6, '#9c8a74'),
  m('miranda', '705', 'uranus', '500@799', 235.8, 0.58), m('ariel', '701', 'uranus', '500@799', 578.9, 0.57),
  m('umbriel', '702', 'uranus', '500@799', 584.7, 0.56, '#7d7b78'), m('titania', '703', 'uranus', '500@799', 788.9, 0.6),
  m('oberon', '704', 'uranus', '500@799', 761.4, 0.59), m('triton', '801', 'neptune', '500@899', 1352.6, 0.66, '#d9c7bd'),
  m('charon', '901', 'pluto', '500@999', 606, 0.62),
]
export const DWARFS: MoonRow[] = [
  m('ceres', '1;', 'sun', '500@10', 469.7, 0.75, '#8d8880'), m('eris', '136199;', 'sun', '500@10', 1163, 0.74, '#dedbd6'),
  m('haumea', '136108;', 'sun', '500@10', 780, 0.72, '#d6d4d0'), m('makemake', '136472;', 'sun', '500@10', 715, 0.72, '#cfa483'),
]
export interface ProbeRow { id: string; name: string; command: string; match: string; stepDays: number; importance: number; aliases?: string[] }
const p = (id: string, name: string, command: string, match: string, stepDays: number, importance: number, aliases?: string[]): ProbeRow =>
  ({ id, name, command, match, stepDays, importance, aliases })
export const PROBES: ProbeRow[] = [
  p('voyager-1', 'Voyager 1', '-31', 'Voyager 1', 10, 0.86), p('voyager-2', 'Voyager 2', '-32', 'Voyager 2', 10, 0.84),
  p('pioneer-10', 'Pioneer 10', '-23', 'Pioneer 10', 10, 0.78), p('pioneer-11', 'Pioneer 11', '-24', 'Pioneer 11', 10, 0.77),
  p('new-horizons', 'New Horizons', '-98', 'New Horizons', 10, 0.82),
  p('parker-solar-probe', 'Parker Solar Probe', '-96', 'Parker', 1, 0.79), p('solar-orbiter', 'Solar Orbiter', '-144', 'Solar Orbiter', 1, 0.7),
  p('webb', 'James Webb Space Telescope', '-170', 'James Webb', 1, 0.83, ['JWST', 'Webb']), p('juno', 'Juno', '-61', 'Juno', 1, 0.7),
  p('lucy', 'Lucy', '-49', 'Lucy', 10, 0.68), p('psyche', 'Psyche', '-255', 'Psyche', 10, 0.68),
  p('europa-clipper', 'Europa Clipper', '-159', 'Europa Clipper', 10, 0.7), p('juice', 'JUICE', '-28', 'JUICE', 10, 0.69, ['Jupiter Icy Moons Explorer']),
]

/** Smooth (cubic Hermite) position between samples; null outside the data. */
export function samplePosition(track: Track, t: Date): Vec3 | null {
  const { jd, pos, vel } = track
  const x = dateToJd(t)
  const EPS = 1e-6
  if (!(x >= jd[0] - EPS && x <= jd[jd.length - 1] + EPS)) return null
  let lo = 0, hi = jd.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (jd[mid] <= x) lo = mid
    else hi = mid
  }
  const h = (jd[hi] - jd[lo]) * 86400
  const s = (x - jd[lo]) / (jd[hi] - jd[lo]), s2 = s * s, s3 = s2 * s
  const f = (k: number) =>
    (2 * s3 - 3 * s2 + 1) * pos[lo][k] + (s3 - 2 * s2 + s) * h * vel[lo][k] + (3 * s2 - 2 * s3) * pos[hi][k] + (s3 - s2) * h * vel[hi][k]
  return [f(0), f(1), f(2)]
}

const ACCESS = (d: SolarData) => d.generated.slice(0, 10)

export function solarDataObjects(data: SolarData, registry: Registry): SpaceObject[] {
  const source = { title: 'Position: NASA JPL Horizons', url: 'https://ssd.jpl.nasa.gov/horizons/', accessed: ACCESS(data) }
  const bodies = [...MOONS, ...DWARFS].map((row): SpaceObject => {
    const el = data.elements[row.id]
    const parent = registry.get(row.parentId)!
    return {
      id: row.id, name: row.name, kind: row.parentId === 'sun' ? 'dwarf' : 'moon', parentId: row.parentId,
      radiusKm: row.radiusKm, importance: row.importance, color: row.color, elements: el, orbitPeriodDays: el.periodDays,
      accuracyNote: `Position is approximate away from ${ACCESS(data)}.`,
      position: (t) => { const c = parent.position(t); return c && add(c, elementsToVec(el, t)) },
      facts: [], sources: [source],
    }
  })
  const probes = PROBES.map((row): SpaceObject => ({
    id: row.id, name: row.name, aliases: row.aliases, kind: 'probe', parentId: 'sun', importance: row.importance, color: '#8ef0c0', viewKm: 400,
    position: (t) => samplePosition(data.tracks[row.id], t), facts: [], sources: [source],
  }))
  return [...bodies, ...probes]
}

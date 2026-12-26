import { add } from '../core/frames'
import { elementsToVec } from '../core/kepler'
import type { Elements, Fact, SpaceObject } from '../core/types'
import type { Registry } from './registry'

export interface MinorMoon { id: string; name: string; planet: string; code: string; el: Elements; radiusKm?: number; year?: string; by?: string }

export function minorMoonObjects(data: { generated: string; moons: MinorMoon[] }, registry: Registry): SpaceObject[] {
  return data.moons.flatMap((m): SpaceObject[] => {
    const parent = registry.get(m.planet)
    if (!parent) return []
    const facts: Fact[] = []
    if (m.year) facts.push({ label: 'Discovered', value: m.year })
    if (m.by) facts.push({ label: 'Found by', value: m.by })
    return [{
      id: m.id, name: m.name, kind: 'moon', parentId: m.planet, radiusKm: m.radiusKm, orbitPeriodDays: m.el.periodDays,
      importance: m.radiusKm ? 0.3 : 0.15, color: '#a8a49c', elements: m.el, viewKm: 5,
      accuracyNote: `Position is approximate away from ${data.generated}.`,
      position: (t) => { const c = parent.position(t); return c && add(c, elementsToVec(m.el, t)) },
      facts,
      sources: [
        { title: 'Orbit: NASA JPL Horizons', url: 'https://ssd.jpl.nasa.gov/horizons/', accessed: data.generated },
        ...(m.year ? [{ title: 'Discovery: NASA JPL moon list', url: 'https://ssd.jpl.nasa.gov/sats/discovery.html', accessed: data.generated }] : []),
        ...(m.radiusKm ? [{ title: 'Size: NASA JPL moon data', url: 'https://ssd.jpl.nasa.gov/sats/phys_par/', accessed: data.generated }] : []),
      ],
    }]
  })
}

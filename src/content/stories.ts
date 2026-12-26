import type { Registry } from '../catalog/registry'
import { hostId, planetId } from '../catalog/stars'
import { add } from '../core/frames'
import { elementsToVec } from '../core/kepler'
import type { Fact, Source, SpaceObject } from '../core/types'
import beyond from './stories/beyond.json'
import bodies from './stories/bodies.json'
import exo from './stories/exo.json'
import moons from './stories/moons.json'
import spacecraft from './stories/spacecraft.json'

export interface Story { paragraphs: string[]; facts: Fact[]; sources: Source[]; status?: string }
interface ExoEntry extends Story { hostPlanet?: string; radiusEarths?: number; orbitKm?: number }

const STARS: Record<string, string> = {
  'Alpha Centauri A': 'hyg-71456', Sirius: 'hyg-32263', Vega: 'hyg-90979', Betelgeuse: 'hyg-27919', Polaris: 'hyg-11734', Rigel: 'hyg-24378', Antares: 'hyg-80519',
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')
export const exoKeyToId = (key: string): string => {
  const [kind, name] = key.includes(':') ? key.split(':') : ['planet', key]
  return kind === 'star' ? STARS[name] ?? hostId(name) : kind === 'exomoon' ? `exomoon-${slug(name)}` : planetId(name)
}

const stories = new Map<string, Story>()
for (const set of [bodies, moons, spacecraft, beyond]) for (const [id, s] of Object.entries(set)) stories.set(id, s as Story)
for (const [key, s] of Object.entries(exo)) stories.set(exoKeyToId(key), s as Story)

export const getStory = (id: string): Story | undefined => stories.get(id)
export const storyIds = (): string[] => [...stories.keys()]
export const beyondEntries = beyond

/** Possible moons of planets around other stars. None is confirmed, and each says so. */
export function exomoonObjects(registry: Registry): SpaceObject[] {
  return Object.entries(exo as Record<string, ExoEntry>).filter(([k]) => k.startsWith('exomoon:')).flatMap(([key, m]): SpaceObject[] => {
    const planet = registry.get(planetId(m.hostPlanet ?? ''))
    if (!planet) return []
    const a = m.orbitKm ?? (planet.radiusKm ?? 70000) * 3
    const el = { a, e: 0, i: 0, om: 0, w: 0, ma: 40, epochJd: 2461400.5, periodDays: 20 }
    return [{
      id: exoKeyToId(key), name: key.slice(8), kind: 'exomoon', parentId: planet.id, radiusKm: m.radiusEarths ? m.radiusEarths * 6371 : undefined,
      viewKm: 4000, importance: 0.3, color: '#c9b8e8', status: m.status, elements: el,
      position: (t) => add(planet.position(t)!, elementsToVec(el, t)),
      accuracyNote: m.orbitKm ? 'Where it is along its orbit is assumed. Its colours are an illustration.' : 'Its distance from the planet is not known, so its place here is only a placeholder. Its colours are an illustration.',
      facts: m.facts, sources: m.sources,
    }]
  })
}

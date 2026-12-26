import type { Registry } from '../catalog/registry'
import { norm, sub } from '../core/frames'
import type { Fact, Kind, SpaceObject } from '../core/types'
import { travelFacts } from '../core/travel'
import { formatDistance, formatLightTime, formatNumber } from '../core/units'

export const KIND_NAMES: Record<Kind, string> = {
  star: 'Star', planet: 'Planet', dwarf: 'Dwarf planet', moon: 'Moon', station: 'Space station', satellite: 'Satellite', probe: 'Spacecraft',
  exoplanet: 'Planet of another star', asteroid: 'Asteroid', comet: 'Comet', exomoon: 'Possible moon of a distant planet', galaxy: 'Galaxy', extragalactic: 'In another galaxy',
}
const SIZELESS: Kind[] = ['station', 'satellite', 'probe', 'galaxy', 'extragalactic']
const lower = (s: string) => s[0].toLowerCase() + s.slice(1)

/** Facts that change with the clock. */
export function liveFacts(o: SpaceObject, r: Registry, t: Date): Fact[] {
  if (o.id === 'earth') return []
  const p = o.position(t), earth = r.get('earth')?.position(t)
  if (!p || !earth) return [{ label: 'Position', value: 'No position data for this date' }]
  const km = norm(sub(p, earth))
  if (o.parentId === 'earth' && o.kind !== 'moon') return [{ label: 'Height above Earth', value: formatDistance(km - 6371) }]
  const out = [{ label: 'Distance from Earth', value: formatDistance(km) }]
  if (km < 9e14) out.push({ label: 'Light takes', value: formatLightTime(km).replace('light-', '') })
  if (km < 100 * 9.46e12) out.push(...travelFacts(km))
  return out
}

/** Facts that do not depend on the clock. */
export function allFacts(o: SpaceObject, r: Registry): Fact[] {
  const out: Fact[] = []
  const parent = o.parentId ? r.get(o.parentId) : undefined
  if (!SIZELESS.includes(o.kind) && o.kind !== 'exoplanet') out.push({ label: 'Width', value: o.radiusKm ? formatDistance(o.radiusKm * 2) : 'Not known' })
  if (parent && o.kind !== 'satellite' && o.kind !== 'station' && o.kind !== 'probe' && o.kind !== 'exoplanet' && o.kind !== 'extragalactic') {
    if (o.orbitPeriodDays) out.push({ label: `Circles ${parent.name === 'Sun' || parent.name === 'Moon' ? 'the ' : ''}${parent.name} every`, value: period(o.orbitPeriodDays) })
  }
  return [...out, ...o.facts]
}
export function period(days: number): string {
  if (days < 2) return `${formatNumber(days * 24)} hours`
  return days < 1000 ? `${formatNumber(days)} days` : `${formatNumber(days / 365.25)} years`
}

/** Facts about the same thing go by different names in stories and catalogues. */
const TOPICS: [string, RegExp][] = [
  ['orbit', /^(circles .* every|year length|time to orbit .*|time per orbit)$/i], ['temperature', /temperature|^(day|night) side$/i], ['mass', /^mass$/i],
  ['found', /^(discovered|announced|first recorded)$/i], ['method', /^found by$/i], ['width', /^(width|size|size across)$/i], ['type', /^(type|star type)$/i],
  ['planets', /planets/i], ['constellation', /^constellation$/i],
]
const topic = (label: string) => TOPICS.find(([, r]) => r.test(label))?.[0] ?? label.toLowerCase()

/** The story's facts, plus calculated ones on subjects the story does not cover. */
export function mergeFacts(own: Fact[], story: Fact[]): Fact[] {
  const covered = new Set(story.map((f) => topic(f.label)))
  return [...own.filter((f) => !covered.has(topic(f.label))), ...story]
}

/** One plain sentence for objects without a written story. */
export function summary(o: SpaceObject, r: Registry): string {
  const parent = o.parentId ? r.get(o.parentId) : undefined
  const fact = (l: string) => { const v = o.facts.find((f) => f.label === l)?.value; return v && v !== 'Not known' ? v : undefined }
  switch (o.kind) {
    case 'satellite': case 'station': {
      const y = fact('Launch year')
      return `An active satellite${y ? ` launched in ${y}` : ''} that circles Earth about every ${fact('Circles Earth every') ?? 'day'}.`
    }
    case 'moon': return `One of ${parent?.name ?? 'its planet'}'s known moons${fact('Discovered') ? `, discovered in ${fact('Discovered')}` : ''}.`
    case 'exoplanet': return `A planet circling the star ${parent?.name ?? ''}, far outside our solar system${fact('Year length') ? `. One year there lasts ${fact('Year length')}` : ''}.`
    case 'star': return `A star${(r.children(o.id).length ? ` with ${r.children(o.id).length} known planet${r.children(o.id).length > 1 ? 's' : ''}` : '')} in our own galaxy, the Milky Way.`
    case 'asteroid': case 'comet': return fact('Type') === 'Visitor from another star system'
      ? 'A visitor from another star system, passing through ours once.'
      : `${/^[AEIOU]/.test(fact('Type') ?? '') ? 'An' : 'A'} ${lower(fact('Type') ?? 'asteroid')}${o.orbitPeriodDays ? `, taking ${period(o.orbitPeriodDays)} to circle the Sun` : ''}.`
    case 'galaxy': return `A galaxy far beyond our own${fact('Constellation') ? `, seen in the direction of ${fact('Constellation')}` : ''}.`
    default: return `${KIND_NAMES[o.kind]}.`
  }
}

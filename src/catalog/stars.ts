import { add, raDecToEcliptic } from '../core/frames'
import { elementsToVec } from '../core/kepler'
import type { Elements, Fact, SpaceObject } from '../core/types'
import { AU_KM, PC_KM, formatNumber } from '../core/units'
import type { Registry } from './registry'

export interface Star { id: string; name: string; ra: number; dec: number; pc: number; mag: number; spect?: string; con?: string; ci?: number; proper?: boolean; host?: string }
export interface Planet {
  name: string; host: string; ra: number; dec: number; pc: number
  radiusEarths?: number; radiusCalculated?: boolean; massEarths?: number; massCalculated?: boolean
  days?: number; orbitAu?: number; orbitCalculated?: boolean; ecc?: number; tempK?: number
  year?: string; method?: string; facility?: string
  starTemp?: number; starRadius?: number; starMass?: number; starType?: string; planets?: number; stars?: number
}

const SUN_KM = 695700, EARTH_KM = 6371
export const planetId = (name: string) => `exo-${name.toLowerCase().replace(/[^a-z0-9+]+/g, '-')}`
export const hostId = (host: string) => `star-${host.toLowerCase().replace(/[^a-z0-9+]+/g, '-')}`

/** Rough colour as the eye sees it, from surface temperature. */
export function tempColor(k: number): string {
  if (k < 3700) return '#ffb37a'
  if (k < 5200) return '#ffd3a1'
  if (k < 6000) return '#fff1dc'
  if (k < 7500) return '#f6f6ff'
  if (k < 10000) return '#d2deff'
  return '#a9c3ff'
}
const typeTemp: Record<string, number> = { O: 35000, B: 15000, A: 8500, F: 6700, G: 5700, K: 4500, M: 3300 }
const typeColor = (s?: string) => tempColor(typeTemp[(s ?? '').trim()[0]] ?? 5700)

const HYG = (accessed: string) => ({ title: 'HYG star database', url: 'https://github.com/astronexus/HYG-Database', accessed })
const NEA = (name: string, accessed: string) => ({ title: 'NASA Exoplanet Archive', url: `https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(name)}`, accessed })

export function starObjects(data: { accessed: string; stars: Star[] }, exo: { accessed: string; planets: Planet[] }): SpaceObject[] {
  const hosts = new Map<string, Planet>()
  const count = new Map<string, number>()
  for (const p of exo.planets) {
    if (!hosts.has(p.host)) hosts.set(p.host, p)
    count.set(p.host, (count.get(p.host) ?? 0) + 1)
  }
  const make = (s: Star | undefined, h: Planet | undefined, id: string, name: string, aliases: string[]): SpaceObject => {
    const at = h ?? s!
    const pos = raDecToEcliptic(at.ra, at.dec, at.pc * PC_KM)
    const radiusKm = h?.starRadius ? h.starRadius * SUN_KM : undefined
    const type = h?.starType ?? s?.spect
    return {
      id, name, aliases, kind: 'star', position: () => pos, radiusKm, viewKm: SUN_KM * 4,
      importance: s?.proper ? Math.min(0.5, 0.42 - s.mag * 0.03) : h ? 0.2 : 0.05,
      magnitude: s?.mag, color: h?.starTemp ? tempColor(h.starTemp) : typeColor(type),
      accuracyNote: radiusKm ? undefined : 'Its size is not in our sources, so it is drawn the size of the Sun.',
      get facts(): Fact[] {
        return [
          { label: 'Star type', value: type ?? 'Not known' },
          ...(h?.starTemp ? [{ label: 'Surface temperature', value: `${formatNumber(Math.round(h.starTemp - 273))} °C` }] : []),
          ...(h?.starMass ? [{ label: 'Mass', value: `${formatNumber(h.starMass)} × the Sun` }] : []),
          ...(h ? [{ label: 'Known planets on this chart', value: String(count.get(h.host)) }] : []),
          ...(s ? [{ label: 'Brightness in our sky', value: `Magnitude ${s.mag}${s.mag <= 6.5 ? ' (visible by eye in a dark sky)' : ''}` }] : []),
        ]
      },
      sources: [...(h ? [NEA(h.host, exo.accessed)] : []), ...(s ? [HYG(data.accessed)] : [])],
    }
  }
  const out: SpaceObject[] = []
  const done = new Set<string>()
  for (const s of data.stars) {
    const h = s.host ? hosts.get(s.host) : undefined
    if (h) done.add(h.host)
    out.push(make(s, h, h ? hostId(h.host) : s.id, s.proper || !h ? s.name : h.host, h ? [h.host, s.name] : []))
  }
  for (const [host, h] of hosts) if (!done.has(host)) out.push(make(undefined, h, hostId(host), host, []))
  return out
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 2 ** 32 }

export function exoplanetObjects(exo: { accessed: string; planets: Planet[] }, registry: Registry): SpaceObject[] {
  return exo.planets.flatMap((p): SpaceObject[] => {
    const star = registry.get(hostId(p.host))
    if (!star) return []
    const el: Elements = {
      a: (p.orbitAu ?? 1) * AU_KM, e: Math.min(p.ecc ?? 0, 0.98), i: 0, om: 0, w: 0, ma: hash(p.name) * 360, epochJd: 2461400.5, periodDays: p.days ?? 365.25,
    }
    const re = p.radiusEarths
    const color = !p.tempK ? '#9db0c4' : p.tempK > 1500 ? '#e07a4a' : p.tempK > 600 ? '#d9b083' : p.tempK > 180 && p.tempK < 330 ? '#6fa8c9' : p.tempK <= 180 ? '#b5cfe6' : '#c7a98a'
    return [{
      id: planetId(p.name), name: p.name, kind: 'exoplanet', parentId: star.id, radiusKm: re ? re * EARTH_KM : undefined, viewKm: EARTH_KM * 2,
      importance: 0.25, color, orbitPeriodDays: p.days, elements: el,
      position: (t) => add(star.position(t)!, elementsToVec(el, t)),
      accuracyNote: `${p.orbitAu ? '' : 'Its orbit size is not known, so it is shown 1 AU from its star as a placeholder. '}The tilt of its orbit and where it is along it are assumed. Its colours are an illustration.`,
      get facts(): Fact[] {
        const approx = (v: string, calc?: boolean) => (calc ? `about ${v} (calculated)` : v)
        return [
          { label: 'Mass', value: p.massEarths ? approx(`${formatNumber(p.massEarths)} × Earth`, p.massCalculated) : 'Not known' },
          { label: 'Width', value: re ? approx(`${formatNumber(re)} × Earth`, p.radiusCalculated) : 'Not known' },
          { label: 'Year length', value: p.days ? `${formatNumber(p.days)} days` : 'Not known' },
          { label: 'Distance from its star', value: p.orbitAu ? approx(`${formatNumber(p.orbitAu)} AU`, p.orbitCalculated) : 'Not known' },
          ...(p.tempK ? [{ label: 'Estimated temperature', value: `${formatNumber(Math.round(p.tempK - 273))} °C` }] : []),
          { label: 'Discovered', value: [p.year, p.facility].filter(Boolean).join(', ') || 'Not known' },
          { label: 'Found by', value: p.method ?? 'Not known' },
        ]
      },
      sources: [NEA(p.name, exo.accessed)],
    }]
  })
}

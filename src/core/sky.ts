import { Body, Equator, Horizon, Illumination, MoonPhase, Observer, SearchRiseSet } from 'astronomy-engine'
import { compass, type Place } from './passes'

export interface Night { start: Date; end: Date }
export interface Seen { id: string; name: string; from: Date; to: Date; best: Date; /** Height at its best, degrees. */ up: number; direction: string; eye: string }
const MIN = 60000, DAY = 86400000
/** The Sun this far below the horizon leaves the sky dark enough for bright planets and stars. */
const DARK = -6
const observer = (p: Place) => new Observer(p.lat, p.lon, 0)

export function lookAt(body: Body, place: Place, t: Date): { up: number; az: number } {
  const o = observer(place), e = Equator(body, t, o, true, true), z = Horizon(t, o, e.ra, e.dec, 'normal')
  return { up: z.altitude, az: z.azimuth }
}
/** The coming night, or what is left of this one. Null where it does not get dark. */
export function nightFor(place: Place, now: Date): Night | null {
  const dark = (ms: number) => lookAt(Body.Sun, place, new Date(ms)).up < DARK
  const cross = (a: number, b: number) => { const was = dark(a); while (b - a > 1000) { const m = (a + b) / 2; if (dark(m) === was) a = m; else b = m } return b }
  let start = dark(+now) ? +now : NaN
  for (let t = +now; t < +now + 2 * DAY; t += 10 * MIN) {
    const is = dark(t + 10 * MIN)
    if (Number.isNaN(start)) { if (is) start = cross(t, t + 10 * MIN); else if (t > +now + DAY) return null } else if (!is) return { start: new Date(start), end: new Date(cross(t, t + 10 * MIN)) }
    else if (t - start > DAY - 20 * MIN) return { start: new Date(start), end: new Date(start + DAY) }
  }
  return null
}

const PLANETS: [string, string, Body][] = [
  ['mercury', 'Mercury', Body.Mercury], ['venus', 'Venus', Body.Venus], ['mars', 'Mars', Body.Mars], ['jupiter', 'Jupiter', Body.Jupiter],
  ['saturn', 'Saturn', Body.Saturn], ['uranus', 'Uranus', Body.Uranus], ['neptune', 'Neptune', Body.Neptune],
]
export const SKY_BODIES = [['moon', 'Moon', Body.Moon] as [string, string, Body], ...PLANETS]
const brightness = (m: number) => (m < -1.5 ? 'Very bright' : m < 1 ? 'Bright' : m < 4 ? 'Easy to see in a dark sky' : m < 6.5 ? 'Needs binoculars' : 'Needs a telescope')

function window(body: Body, place: Place, night: Night, low: number) {
  let from = 0, to = 0, best = 0, up = -90
  for (let t = +night.start; ; t = Math.min(t + 10 * MIN, +night.end)) {
    const h = lookAt(body, place, new Date(t)).up
    if (h > low) { from ||= t; to = t; if (h > up) { up = h; best = t } }
    if (t >= +night.end) break
  }
  return from ? { from: new Date(from), to: new Date(to), best: new Date(best), up, direction: compass(lookAt(body, place, new Date(best)).az) } : null
}
/** Planets that rise well above the horizon while it is dark, brightest first. */
export function planetsTonight(place: Place, night: Night): Seen[] {
  return PLANETS.flatMap(([id, name, body]) => {
    // Mercury and Venus never climb far from the Sun, so look for them lower down.
    const w = window(body, place, night, body === Body.Mercury || body === Body.Venus ? 4 : 10)
    return w ? [{ id, name, ...w, mag: Illumination(body, w.best).mag }] : []
  }).sort((a, b) => a.mag - b.mag).map(({ mag, ...x }) => ({ ...x, eye: brightness(mag) }))
}

export interface MoonInfo { name: string; /** Percent of its face in sunlight. */ lit: number; rise?: Date; set?: Date; seen: boolean; phase: number }
export function moonTonight(place: Place, night: Night): MoonInfo {
  const mid = new Date((+night.start + +night.end) / 2), phase = MoonPhase(mid)
  // The four main phases last about a day each; in between, the Moon is a crescent or gibbous.
  const near = (a: number) => Math.abs(((phase - a + 540) % 360) - 180) < 7
  const name = near(0) ? 'New Moon' : near(90) ? 'First quarter' : near(180) ? 'Full Moon' : near(270) ? 'Last quarter'
    : phase < 90 ? 'Growing crescent' : phase < 180 ? 'Nearly full, and growing' : phase < 270 ? 'Just past full, and shrinking' : 'Shrinking crescent'
  const day = (d: number) => { const e = SearchRiseSet(Body.Moon, observer(place), d, night.start, 1)?.date; return e && +e < +night.end ? e : undefined }
  return { name, phase, lit: Math.round(Illumination(Body.Moon, mid).phase_fraction * 100), rise: day(1), set: day(-1), seen: !!window(Body.Moon, place, night, 3) }
}

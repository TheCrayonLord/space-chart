import { Body, NextGlobalSolarEclipse, SearchGlobalSolarEclipse, SearchLunarEclipse, SearchMaxElongation, SearchMoonPhase, SearchPlanetApsis, SearchRelativeLongitude, Seasons, NextPlanetApsis } from 'astronomy-engine'
import { MAX_DATE } from './clock'
import { norm, sub } from './frames'
import { bodyAxes } from './orientation'
import type { SpaceObject, Vec3 } from './types'

export interface Event { label: string; date: Date }
const DAY = 86400000
const BODY: Record<string, Body> = {
  mercury: Body.Mercury, venus: Body.Venus, earth: Body.Earth, mars: Body.Mars, jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune, pluto: Body.Pluto,
}
export const hasPredictions = (o: SpaceObject) => o.kind === 'planet' || o.kind === 'dwarf' || o.id === 'moon'

/** Next time the distance between two things stops shrinking and starts growing. */
function nextClosest(o: SpaceObject, earth: SpaceObject, from: Date): Date | null {
  const far = (ms: number) => { const a = o.position(new Date(ms)), b = earth.position(new Date(ms)); return a && b ? norm(sub(a, b)) : NaN }
  const step = 4 * DAY
  let a = far(+from), b = far(+from + step)
  for (let t = +from + 2 * step; t < +from + 1000 * DAY; t += step) {
    const c = far(t)
    if (Number.isNaN(c)) return null
    if (b < a && b <= c) {
      let lo = t - 2 * step, hi = t
      while (hi - lo > 60000) { const m = (hi - lo) / 3; if (far(lo + m) < far(hi - m)) hi -= m; else lo += m }
      return new Date((lo + hi) / 2)
    }
    a = b; b = c
  }
  return null
}

/** What happens next for a planet, dwarf planet or the Moon, soonest first. */
export function comingUp(o: SpaceObject, earth: SpaceObject, from: Date): Event[] {
  if (!hasPredictions(o)) return []
  const out: Event[] = [], put = (label: string, date?: Date | null) => { if (date && +date > +from && +date <= MAX_DATE) out.push({ label, date }) }
  if (o.id === 'earth') {
    const y = from.getUTCFullYear()
    const all = [Seasons(y), Seasons(y + 1)].flatMap((s): Event[] => [
      { label: 'Northern spring begins', date: s.mar_equinox.date }, { label: 'Northern summer begins', date: s.jun_solstice.date },
      { label: 'Northern autumn begins', date: s.sep_equinox.date }, { label: 'Northern winter begins', date: s.dec_solstice.date }])
    const next = all.find((e) => +e.date > +from)
    put(next?.label ?? '', next?.date)
    let e = SearchGlobalSolarEclipse(from)
    if (+e.peak.date <= +from) e = NextGlobalSolarEclipse(e.peak)
    put(`Solar eclipse (${e.kind})`, e.peak.date)
  } else if (o.id === 'moon') {
    put('New Moon', SearchMoonPhase(0, from, 40)?.date)
    put('Full Moon', SearchMoonPhase(180, from, 40)?.date)
    const e = SearchLunarEclipse(from)
    put(`Lunar eclipse (${e.kind === 'penumbral' ? 'faint' : e.kind})`, e.peak.date)
  } else {
    put('Closest to Earth', nextClosest(o, earth, from))
    if (o.id === 'mercury' || o.id === 'venus') {
      const e = SearchMaxElongation(BODY[o.id], from)
      put(`Best in the ${e.visibility} sky`, e.time.date)
    } else if (BODY[o.id]) put('Opposite the Sun, up all night', SearchRelativeLongitude(BODY[o.id], 0, from).date)
  }
  if (BODY[o.id] && o.id !== 'pluto') {
    let a = SearchPlanetApsis(BODY[o.id], from)
    if (a.kind !== 0) a = NextPlanetApsis(BODY[o.id], a)
    put('Closest to the Sun', a.time.date)
  }
  return out.sort((a, b) => +a.date - +b.date)
}

/** Where on a world the Sun is straight overhead, in degrees (north and east positive). */
export function sunlight(id: string, fromSun: Vec3, t: Date): { lat: number; lon: number } | null {
  const axes = bodyAxes(id, t), n = norm(fromSun)
  if (!axes || !n) return null
  const dot = (a: Vec3) => -(a[0] * fromSun[0] + a[1] * fromSun[1] + a[2] * fromSun[2]) / n
  const deg = 180 / Math.PI
  return { lat: Math.asin(dot(axes.y)) * deg, lon: Math.atan2(-dot(axes.z), dot(axes.x)) * deg }
}

export function shiftDate(t: Date, by: 'day' | 'month' | 'year'): Date {
  if (by === 'day') return new Date(+t + DAY)
  const months = by === 'month' ? 1 : 12, d = new Date(t)
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(t.getUTCDate(), last))
  return d
}

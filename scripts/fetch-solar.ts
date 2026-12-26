import { writeFileSync } from 'node:fs'
import { DWARFS, MOONS, PROBES, type SolarData, type Track } from '../src/catalog/probes'
import type { Elements, Vec3 } from '../src/core/types'
import { assertSolar } from './validate'

const DAY = 86400000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)

async function horizons(params: Record<string, string>): Promise<string> {
  const q = new URLSearchParams({ format: 'text', OBJ_DATA: 'NO', CSV_FORMAT: 'YES', OUT_UNITS: 'KM-S', REF_PLANE: 'ECLIPTIC' })
  for (const [k, v] of Object.entries(params)) q.set(k, `'${v}'`)
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`, { signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Horizons answered ${r.status}`)
      return await r.text()
    } catch (e) {
      if (n === 4) throw e
      await new Promise((f) => setTimeout(f, 2000 * n))
    }
  }
}
function rows(text: string, name: string): number[][] {
  const target = /Target body name:\s*(.*?)\s*(\{|$)/m.exec(text)?.[1] ?? ''
  const body = /\$\$SOE\n([\s\S]*?)\$\$EOE/.exec(text)?.[1]
  if (!body) throw new Error(`no data for ${name}: ${text.slice(-600)}`)
  if (!target.toLowerCase().includes(name.toLowerCase())) throw new Error(`asked for ${name}, got ${target}`)
  return body.trim().split('\n').map((l) => l.split(',').filter((_, k) => k !== 1).map(Number))
}

const today = Date.parse(iso(Date.now()))
const data: SolarData = { generated: iso(today), elements: {}, tracks: {} }

for (const b of [...MOONS, ...DWARFS]) {
  const text = await horizons({ COMMAND: b.command, EPHEM_TYPE: 'ELEMENTS', CENTER: b.center, START_TIME: iso(today - 30 * DAY), STOP_TIME: iso(today + 30 * DAY), STEP_SIZE: '30d' })
  // jd, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
  const r = rows(text, b.name)
  const mid = r[1]
  const period = (x: number[]) => x[12] / 86400
  const el: Elements = { a: mid[10], e: mid[1], i: mid[3], om: mid[4], w: mid[5], ma: mid[8], epochJd: mid[0], periodDays: period(mid) }
  if (b.parentId !== 'sun') {
    // Average speed over 60 days is steadier than the momentary one JPL lists.
    const long = (x: number[]) => x[4] + x[5] + x[8]
    const span = r[2][0] - r[0][0]
    const frac = long(r[2]) - long(r[0])
    const turns = Math.round((360 * span / el.periodDays - frac) / 360)
    el.periodDays = (360 * span) / (turns * 360 + frac)
  }
  data.elements[b.id] = el
  console.log(b.id, el.periodDays.toFixed(4))
}

for (const p of PROBES) {
  let start = today - 365 * DAY, stop = today + 3 * 365 * DAY
  let text = ''
  for (let n = 0; n < 4; n++) {
    text = await horizons({ COMMAND: p.command, EPHEM_TYPE: 'VECTORS', CENTER: '500@10', START_TIME: iso(start), STOP_TIME: iso(stop), STEP_SIZE: `${p.stepDays}d`, VEC_TABLE: '2' })
    const lim = /No ephemeris for target.*?(prior to|after) A\.D\. (\d{4}-[A-Z]{3}-\d{2})/is.exec(text)
    if (!lim) break
    const at = Date.parse(lim[2].replace(/-/g, ' ') + ' UTC')
    if (lim[1].toLowerCase() === 'after') stop = at - DAY
    else start = at + DAY
  }
  const track: Track = { jd: [], pos: [], vel: [] }
  for (const r of rows(text, p.match)) {
    track.jd.push(r[0])
    track.pos.push([r[1], r[2], r[3]].map((x) => Math.round(x * 10) / 10) as Vec3)
    track.vel.push([r[4], r[5], r[6]].map((x) => Number(x.toFixed(6))) as Vec3)
  }
  data.tracks[p.id] = track
  console.log(p.id, iso(start), iso(stop), track.jd.length)
}
assertSolar(data)
writeFileSync('public/data/solar.json', JSON.stringify(data))

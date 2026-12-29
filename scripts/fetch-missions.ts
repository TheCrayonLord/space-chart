import { writeFileSync } from 'node:fs'
import type { Mission, MissionData, Near } from '../src/catalog/missions'
import { samplePosition, type Track } from '../src/catalog/probes'
import { coreSolarObjects } from '../src/catalog/solar'
import { norm, sub } from '../src/core/frames'
import type { Vec3 } from '../src/core/types'
import { getText } from './web'

// Whole journeys from launch, from NASA JPL Horizons. Takes a few minutes; run by hand.
type Row = { jd: number; pos: Vec3; vel: Vec3 }
interface Plan { command: string; match: string; from: string; to: string; step: string; flybys: [string, string][]; orbit?: [string, string] }
const PLANS: Record<string, Plan> = {
  'voyager-1': { command: '-31', match: 'Voyager 1', from: '1977-09-05 14:00', to: '2050-01-01', step: '2d', flybys: [['jupiter', '1979-03-05'], ['saturn', '1980-11-12']] },
  'voyager-2': { command: '-32', match: 'Voyager 2', from: '1977-08-20 15:33', to: '2050-01-01', step: '2d', flybys: [['jupiter', '1979-07-09'], ['saturn', '1981-08-26'], ['uranus', '1986-01-24'], ['neptune', '1989-08-25']] },
  'pioneer-10': { command: '-23', match: 'Pioneer 10', from: '1972-03-03 02:05', to: '2049-12-31', step: '2d', flybys: [['jupiter', '1973-12-04']] },
  'pioneer-11': { command: '-24', match: 'Pioneer 11', from: '1973-04-06 02:26', to: '2049-12-31', step: '2d', flybys: [['jupiter', '1974-12-03'], ['saturn', '1979-09-01']] },
  'new-horizons': { command: '-98', match: 'New Horizons', from: '2006-01-19 19:52', to: '2049-12-31', step: '2d', flybys: [['jupiter', '2007-02-28'], ['pluto', '2015-07-14']] },
  'parker-solar-probe': { command: '-96', match: 'Parker', from: '2018-08-12 08:17', to: '2032-12-31', step: '6h', flybys: [['venus', '2018-10-03'], ['venus', '2019-12-26'], ['venus', '2020-07-11'], ['venus', '2021-02-20'], ['venus', '2021-10-16'], ['venus', '2023-08-21'], ['venus', '2024-11-06']] },
  'solar-orbiter': { command: '-144', match: 'Solar Orbiter', from: '2020-02-10 04:57', to: '2030-11-19', step: '12h', flybys: [['venus', '2020-12-27'], ['venus', '2021-08-09'], ['earth', '2021-11-27'], ['venus', '2022-09-04'], ['venus', '2025-02-18'], ['venus', '2026-12-24']] },
  juno: { command: '-61', match: 'Juno', from: '2011-08-05 17:20', to: '2016-06-25', step: '1d', flybys: [['earth', '2013-10-09']], orbit: ['jupiter', '2028-09-01'] },
  lucy: { command: '-49', match: 'Lucy', from: '2021-10-16 10:34', to: '2033-03-13', step: '1d', flybys: [['earth', '2022-10-16'], ['earth', '2024-12-13'], ['earth', '2030-12-26']] },
  psyche: { command: '-255', match: 'Psyche', from: '2023-10-13 15:24', to: '2029-02-27', step: '1d', flybys: [['mars', '2026-05-15']] },
  'europa-clipper': { command: '-159', match: 'Europa Clipper', from: '2024-10-14 16:16', to: '2030-04-20', step: '1d', flybys: [['mars', '2025-03-01'], ['earth', '2026-12-03']] },
  juice: { command: '-28', match: 'JUICE', from: '2023-04-14 12:44', to: '2031-07-20', step: '1d', flybys: [['earth', '2024-08-20'], ['venus', '2025-08-31'], ['earth', '2026-09-29'], ['earth', '2029-01-18']] },
}
const CENTRE: Record<string, string> = { venus: '299', earth: '399', mars: '499', jupiter: '599', saturn: '699', uranus: '799', neptune: '899', pluto: '999' }
/** Days either side of closest approach that count as "near". */
const SPAN: Record<string, number> = { venus: 4, earth: 4, mars: 4, jupiter: 20, saturn: 20, uranus: 15, neptune: 15, pluto: 8 }
const chart = new Map(coreSolarObjects().map((o) => [o.id, o]))
const DAY = 86400
const toDate = (jd: number) => new Date((jd - 2440587.5) * DAY * 1000 - 69184)
const stamp = (jd: number) => new Date(Math.round((jd - 2440587.5) * 1440) * 60000).toISOString().slice(0, 16).replace('T', ' ')
const jdOf = (s: string) => Date.parse(s.length > 10 ? s.replace(' ', 'T') + 'Z' : s + 'T00:00Z') / DAY / 1000 + 2440587.5

async function vectors(command: string, match: string, from: string, to: string, step: string): Promise<Row[]> {
  const q = new URLSearchParams({ format: 'text', OBJ_DATA: 'NO', CSV_FORMAT: 'YES', OUT_UNITS: 'KM-S', REF_PLANE: 'ECLIPTIC' })
  for (const [k, v] of Object.entries({ COMMAND: command, EPHEM_TYPE: 'VECTORS', CENTER: '500@10', START_TIME: from, STOP_TIME: to, STEP_SIZE: step, VEC_TABLE: '2' })) q.set(k, `'${v}'`)
  const text = await getText(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)
  const name = /Target body name:\s*(.*?)\s*(\{|$)/m.exec(text)?.[1] ?? ''
  const body = /\$\$SOE\n([\s\S]*?)\$\$EOE/.exec(text)?.[1]
  if (!body || !name.toLowerCase().includes(match.toLowerCase())) throw new Error(`${match} ${from} ${to}: ${text.slice(-300)}`)
  return body.trim().split('\n').map((l) => { const c = l.split(',').filter((_, k) => k !== 1).map(Number); return { jd: c[0], pos: [c[1], c[2], c[3]], vel: [c[4], c[5], c[6]] } })
}
const track = (r: Row[]): Track => ({ jd: r.map((x) => x.jd), pos: r.map((x) => x.pos), vel: r.map((x) => x.vel) })
const ease = (x: number) => { const s = Math.min(1, Math.max(0, x)); return s * s * (3 - 2 * s) }

/** Drops samples that smooth interpolation can bring back closely enough. */
function thin(rows: Row[], tolerance: (r: Row) => number): Row[] {
  const out = [rows[0]]
  const fits = (a: number, b: number) => {
    const t = track([rows[a], rows[b]])
    for (let k = a + 1; k < b; k++) if (norm(sub(samplePosition(t, toDate(rows[k].jd))!, rows[k].pos)) > tolerance(rows[k])) return false
    return true
  }
  for (let a = 0; a < rows.length - 1;) {
    let step = 1
    while (a + step * 2 < rows.length && fits(a, a + step * 2)) step *= 2
    let b = Math.min(a + step, rows.length - 1)
    for (let s = step >> 1; s >= 1; s >>= 1) if (b + s < rows.length && fits(a, b + s)) b += s
    out.push(rows[b]); a = b
  }
  return out
}

async function build(id: string, p: Plan): Promise<Mission> {
  let rows = await vectors(p.command, p.match, p.from, p.to, p.step)
  const start = jdOf(p.from), end = p.orbit ? jdOf(p.orbit[1]) : jdOf(p.to)
  const near: Near[] = []
  const corrections: { body: string; from: number; to: number; ramp: number; planet: Track }[] = []
  const visit = async (body: string, at: number, isLaunch = false) => {
    const span = isLaunch ? 4 : SPAN[body]
    const from = Math.max(start, at - span), to = Math.min(end, at + span), wide = [Math.max(start, from - span), Math.min(end, to + span)]
    const [fine, planet] = [await vectors(p.command, p.match, stamp(wide[0]), stamp(wide[1]), '30m'), await vectors(CENTRE[body], body, stamp(wide[0] - 1), stamp(wide[1] + 1), '6h')]
    const pt = track(planet), dist = (r: Row) => norm(sub(r.pos, samplePosition(pt, toDate(r.jd))!))
    let best = fine.reduce((a, b) => (dist(b) < dist(a) ? b : a))
    const finer = await vectors(p.command, p.match, stamp(Math.max(start, best.jd - 0.25)), stamp(best.jd + 0.25), '2m')
    best = finer.reduce((a, b) => (dist(b) < dist(a) ? b : a))
    rows = [...rows, ...fine, ...finer]
    if (!isLaunch) near.push({ body, from, to, at: best.jd, km: Math.round(dist(best)) })
    corrections.push({ body, from: isLaunch ? start - 9 : from, to, ramp: span, planet: pt })
  }
  await visit('earth', start, true)
  for (const [body, day] of p.flybys) await visit(body, jdOf(day) + 0.5)
  if (p.orbit) {
    const [body] = p.orbit, arrive = jdOf(p.to)
    const planet: Row[] = [], slow: Row[] = []
    for (let a = arrive - 60; a < end; a += 1400) planet.push(...await vectors(CENTRE[body], body, stamp(a), stamp(Math.min(a + 1400, end + 1)), '1d'))
    for (let a = arrive; a < end; a += 700) slow.push(...await vectors(p.command, p.match, stamp(a), stamp(Math.min(a + 700, end)), '1h'))
    const tidy = (r: Row[]) => r.sort((x, y) => x.jd - y.jd).filter((x, k) => !k || x.jd - r[k - 1].jd > 1e-5)
    const pt = track(tidy(planet)), all = tidy(slow), d = all.map((r) => norm(sub(r.pos, samplePosition(pt, toDate(r.jd))!)))
    const low = all.filter((_, k) => k > 0 && k < d.length - 1 && d[k] < d[k - 1] && d[k] <= d[k + 1] && d[k] < 1.5e6)
    const fine: Row[] = []
    for (const r of low) fine.push(...await vectors(p.command, p.match, stamp(r.jd - 0.2), stamp(Math.min(end, r.jd + 0.2)), '4m'))
    rows = [...rows, ...all, ...fine]
    const best = fine.find((r) => Math.abs(r.jd - low[0].jd) < 0.2 && fine.filter((q) => Math.abs(q.jd - low[0].jd) < 0.2).every((q) => norm(sub(q.pos, samplePosition(pt, toDate(q.jd))!)) >= norm(sub(r.pos, samplePosition(pt, toDate(r.jd))!))))!
    near.push({ body, from: arrive, to: end, at: best.jd, km: Math.round(norm(sub(best.pos, samplePosition(pt, toDate(best.jd))!))) })
    corrections.push({ body, from: arrive, to: end + 99, ramp: 55, planet: pt })
    console.log(`  ${low.length} close passes`)
  }
  rows.sort((a, b) => a.jd - b.jd)
  rows = rows.filter((r, k) => !k || r.jd - rows[k - 1].jd > 1e-5)
  // Our planets come from a simpler formula than JPL's and can be off by thousands of km. Near a planet we keep the craft's
  // place relative to that planet exact, easing in and out so there is no jump.
  const shift = (c: (typeof corrections)[number], jd: number): Vec3 | null => {
    const w = jd < c.from ? ease(1 - (c.from - jd) / c.ramp) : jd > c.to ? ease(1 - (jd - c.to) / c.ramp) : 1
    const real = w > 0 ? samplePosition(c.planet, toDate(jd)) : null
    if (!real) return null
    const d = sub(chart.get(c.body)!.position(toDate(jd))!, real)
    return [d[0] * w, d[1] * w, d[2] * w]
  }
  const distance = new Map<Row, number>()
  rows = rows.map((r) => {
    const out: Row = { jd: r.jd, pos: [...r.pos], vel: [...r.vel] }
    for (const c of corrections) {
      const s = shift(c, r.jd)
      if (!s) continue
      const a = shift(c, r.jd - 0.02), b = shift(c, r.jd + 0.02)
      for (let k = 0; k < 3; k++) { out.pos[k] += s[k]; if (a && b) out.vel[k] += (b[k] - a[k]) / (0.04 * DAY) }
      distance.set(out, norm(sub(r.pos, samplePosition(c.planet, toDate(r.jd))!)))
    }
    return out
  })
  const kept = thin(rows, (r) => Math.min(15000, Math.max(60, (distance.get(r) ?? 1e9) * 0.002)))
  console.log(id, rows.length, '→', kept.length, near.map((n) => `${n.body} ${toDate(n.at).toISOString().slice(0, 16)} ${n.km} km`).join(', '))
  return {
    jd: kept.map((r) => Number(r.jd.toFixed(5))), near: near.map((n) => ({ ...n, from: Number(n.from.toFixed(3)), to: Number(n.to.toFixed(3)), at: Number(n.at.toFixed(4)) })),
    pos: kept.flatMap((r) => r.pos.map(Math.round)), vel: kept.flatMap((r) => r.vel.map((v) => Number(v.toFixed(5)))),
  }
}

const only = process.argv.slice(2)
const missions: MissionData['missions'] = {}
await Promise.all([0, 1, 2].map(async (lane) => { for (const [id, p] of Object.entries(PLANS).filter(([id]) => !only.length || only.includes(id)).filter((_, k) => k % 3 === lane)) missions[id] = await build(id, p) }))
const file = only.length ? process.env.OUT ?? '/dev/null' : 'public/data/missions.json'
const sorted = Object.fromEntries(Object.keys(PLANS).filter((id) => missions[id]).map((id) => [id, missions[id]]))
writeFileSync(file, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), missions: sorted } satisfies MissionData))

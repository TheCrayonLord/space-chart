/** Asteroids, distant icy worlds and comets, brightest first. There are over a million known; these are the notable part. */
import { writeFileSync } from 'node:fs'
import type { SmallBody } from '../src/catalog/smallbodies'
import { num, round } from './csv'
import { getText } from './web'

const FIELDS = 'pdes,full_name,name,class,H,diameter,rot_per,first_obs,e,q,i,om,w,tp,per'
async function query(params: Record<string, string>): Promise<Record<string, string>[]> {
  const url = `https://ssd-api.jpl.nasa.gov/sbdb_query.api?${new URLSearchParams({ fields: FIELDS, 'full-prec': '1', ...params })}`
  const d = JSON.parse(await getText(url)) as { fields: string[]; data: (string | null)[][] }
  return d.data.map((r) => Object.fromEntries(d.fields.map((f, k) => [f, r[k] ?? ''])))
}
const where = (...c: string[]) => ({ 'sb-cdata': JSON.stringify({ AND: c }) })
const own = new Set(['1', '134340', '136199', '136108', '136472']) // dwarf planets already on the chart

const sets = [
  await query({ 'sb-kind': 'a', 'sb-class': 'IMB,MBA,OMB,TJN', ...where('H|LT|11.5') }),
  await query({ 'sb-kind': 'a', 'sb-class': 'TNO,CEN', ...where('H|LT|7') }),
  await query({ 'sb-kind': 'a', 'sb-class': 'ATE,APO,AMO,IEO', ...where('H|LT|22', 'name|DF') }),
  await query({ 'sb-kind': 'c', ...where('e|LT|0.99', 'per|LT|73050') }),
  await query({ 'sb-kind': 'c', ...where('e|GT|2') }),
  await query({ 'sb-kind': 'a', ...where('e|GT|1.1') }),
]
const out = new Map<string, SmallBody>()
sets.forEach((rows, set) => {
  for (const r of rows) {
    if (own.has(r.pdes)) continue
    const v = { q: num(r.q), e: num(r.e), i: num(r.i), om: num(r.om), w: num(r.w), tp: num(r.tp) }
    if (Object.values(v).some((x) => x === undefined) || !(v.q! > 0) || v.e === 1) continue
    const comet = set === 3 || set === 4
    const full = r.full_name.trim().replace(/\s+/g, ' ')
    const b: SmallBody = {
      id: `sb-${r.pdes.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: comet ? full : r.name || full.replace(/^\((.*)\)$/, '$1'),
      group: set >= 4 ? 'interstellar' : comet ? 'comet' : r.class,
      q: round(v.q!, 7), e: round(v.e!, 7), i: round(v.i!, 4), om: round(v.om!, 4), w: round(v.w!, 4), tp: round(v.tp!, 4),
    }
    if (num(r.diameter)) b.km = num(r.diameter)
    if (num(r.H) !== undefined) b.H = num(r.H)
    if (num(r.rot_per)) b.spin = num(r.rot_per)
    if (r.name && !comet) b.pdes = r.pdes
    out.set(b.id, b)
  }
  console.log(set, rows.length)
})
if (out.size < 3000) throw new Error(`only ${out.size} small bodies`)
writeFileSync('public/data/smallbodies.json', JSON.stringify({ accessed: new Date().toISOString().slice(0, 10), bodies: [...out.values()] }))
console.log(`${out.size} saved;`, [...out.values()].filter((b) => b.group === 'interstellar').map((b) => b.name).join(' | '))

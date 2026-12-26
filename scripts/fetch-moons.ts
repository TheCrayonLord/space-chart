/** Every known moon of the planets, Pluto, Eris and Haumea. Run by hand now and then; new moons are found every year. */
import { writeFileSync } from 'node:fs'
import { MOONS } from '../src/catalog/probes'
import type { MinorMoon } from '../src/catalog/moons'
import { getText } from './web'

const strip = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const table = (html: string) =>
  [...html.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map((c) => strip(c[0])))
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const CENTER: Record<string, string> = { Mars: '499', Jupiter: '599', Saturn: '699', Uranus: '799', Neptune: '899', Pluto: '999' }

const elem = table(await getText('https://ssd.jpl.nasa.gov/sats/elem/')).filter((r) => r.length > 13 && /^\d+$/.test(r[3]))
const phys = new Map(table(await getText('https://ssd.jpl.nasa.gov/sats/phys_par/')).filter((r) => r.length >= 6).map((r) => [r[2], parseFloat(r[4])]))
const found = new Map<string, { year: string; by: string; name: string }>()
for (const r of table(await getText('https://ssd.jpl.nasa.gov/sats/discovery.html'))) {
  if (r.length < 5) continue
  for (const n of [r[1], ...r[2].split('/').length ? [r[2]] : []]) if (n) found.set(norm(n), { year: r[3], by: r[4], name: r[1] || r[2] })
}
// Two names are cut short or misspelled in JPL's orbit table.
const SPELLING: Record<string, string> = { Magaclite: 'Megaclite', Philophrosyn: 'Philophrosyne' }
const major = new Set(MOONS.map((m) => m.command))
const today = new Date().toISOString().slice(0, 10)
const next = new Date(Date.now() + 86400000).toISOString().slice(0, 10)

const wanted = elem.filter((r) => CENTER[r[1]] && !major.has(r[3]))
  .map((r) => ({ planet: r[1].toLowerCase(), name: r[2], code: r[3], center: CENTER[r[1]], period: parseFloat(r[13]) }))
const out: MinorMoon[] = []
const failed: string[] = []

async function one(w: { planet: string; name: string; code: string; center: string; period?: number }) {
  const q = new URLSearchParams({ format: 'text', OBJ_DATA: 'NO', CSV_FORMAT: 'YES', OUT_UNITS: 'KM-S', REF_PLANE: 'ECLIPTIC' })
  let text = ''
  // A few moons (Daphnis) have JPL data only up to 2018, so fall back to that date and run the orbit forward.
  for (const [from, to] of [[today, next], ['2018-01-15', '2018-01-16']]) {
    const p = { COMMAND: w.code, EPHEM_TYPE: 'ELEMENTS', CENTER: `500@${w.center}`, START_TIME: from, STOP_TIME: to, STEP_SIZE: '1d' }
    for (const [k, v] of Object.entries(p)) q.set(k, `'${v}'`)
    text = await getText(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)
    if (text.includes('$$SOE')) break
  }
  const line = /\$\$SOE\n(.*)/.exec(text)?.[1]
  if (!line) { failed.push(`${w.name} (${w.code})`); return }
  const x = line.split(',').filter((_, k) => k !== 1).map(Number)
  const d = found.get(norm(SPELLING[w.name] ?? w.name))
  const m: MinorMoon = {
    id: `moon-${w.code}`, name: (d?.name || w.name).replace(/_/g, ' '), planet: w.planet, code: w.code,
    el: { a: x[10], e: x[1], i: x[3], om: x[4], w: x[5], ma: x[8], epochJd: x[0], periodDays: w.period && w.period > 0 ? w.period : x[12] / 86400 },
  }
  const radius = phys.get(w.code)
  if (radius) m.radiusKm = radius
  if (d) { m.year = d.year; m.by = d.by }
  if (![m.el.a, m.el.e, m.el.ma, m.el.periodDays].every(Number.isFinite) || m.el.e >= 1) { failed.push(w.name); return }
  out.push(m)
}
for (const w of wanted) await one(w)
for (const w of [
  { planet: 'eris', name: 'Dysnomia', code: '120136199', center: '920136199' },
]) await one(w)
if (out.length < 380) throw new Error(`only ${out.length} moons; failed: ${failed.join(', ')}`)
writeFileSync('public/data/moons.json', JSON.stringify({ generated: today, moons: out }))
console.log(`${out.length} moons saved; no data for: ${failed.join(', ') || 'none'}; without discovery info: ${out.filter((m) => !m.year).map((m) => m.name).join(', ')}`)

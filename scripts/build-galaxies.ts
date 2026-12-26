import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { GalaxyRow } from '../src/catalog/galaxies'
import { C_KM_S, LY_KM, PC_KM } from '../src/core/units'
import { num, parseCsv, round } from './csv'
import { getText } from './web'

/** Present-day distance in a flat universe: H0 = 67.7 km/s/Mpc, matter 0.31. */
export function comovingKm(z: number): number {
  const n = 200, h = z / n
  const f = (x: number) => 1 / Math.sqrt(0.31 * (1 + x) ** 3 + 0.69)
  let sum = f(0) + f(z)
  for (let k = 1; k < n; k++) sum += (k % 2 ? 4 : 2) * f(k * h)
  return ((sum * h) / 3) * (C_KM_S / 67.7) * 1e6 * PC_KM
}

/** Galaxies far enough for redshift to give a fair distance. Nearer ones are hand-sourced, so `skip` names those. */
export function parseGalaxies(csv: string, skip: Set<string>): GalaxyRow[] {
  const out: GalaxyRow[] = []
  for (const r of parseCsv(csv, ';')) {
    const z = num(r.Redshift)
    if (r.Type !== 'G' || z === undefined || z <= 0.003 || skip.has(r.Name)) continue
    const [h, m, s] = r.RA.split(':').map(Number)
    const d = /^([+-])(\d+):(\d+):([\d.]+)/.exec(r.Dec)
    if (!d || ![h, m, s].every(Number.isFinite)) continue
    const dec = (d[1] === '-' ? -1 : 1) * (Number(d[2]) + Number(d[3]) / 60 + Number(d[4]) / 3600)
    const km = comovingKm(z), arcmin = num(r.MajAx)
    const g: GalaxyRow = {
      name: r.Name.replace(/^([A-Z]+)0*(\d+)(.*)$/, '$1 $2$3'), ra: round((h + m / 60 + s / 3600) * 15, 5), dec: round(dec, 5),
      mly: round(km / LY_KM / 1e6, 2),
    }
    if (r.Const) g.con = r.Const
    if (r.Hubble) g.type = r.Hubble
    if (r.M) g.messier = Number(r.M)
    if (r['Common names']) g.common = r['Common names'].split(',')[0]
    if (arcmin) g.kly = round(((arcmin / 60) * (Math.PI / 180) * km) / (1 + z) / LY_KM / 1000, 1)
    out.push(g)
  }
  return out
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const beyond = JSON.parse(readFileSync('src/content/stories/beyond.json', 'utf8')) as Record<string, unknown>
  const NGC: Record<string, string> = { m31: 'NGC0224', m33: 'NGC0598', m51: 'NGC5194', m81: 'NGC3031', m82: 'NGC3034', m87: 'NGC4486', m101: 'NGC5457', m104: 'NGC4594' }
  const skip = new Set(Object.keys(beyond).flatMap((id) => NGC[id] ?? []))
  const galaxies = parseGalaxies(await getText('https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/NGC.csv'), skip)
  if (galaxies.length < 4000) throw new Error(`only ${galaxies.length} galaxies`)
  writeFileSync('public/data/galaxies.json', JSON.stringify({ accessed: new Date().toISOString().slice(0, 10), galaxies }))
  console.log(`${galaxies.length} galaxies saved`)
}

import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { Planet, Star } from '../src/catalog/stars'
import { num, parseCsv, round } from './csv'
import { getText } from './web'

const HYG_URL = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv'
const COLS = 'pl_name,hostname,pl_rade,pl_bmasse,pl_orbper,pl_orbsmax,pl_orbeccen,pl_eqt,disc_year,discoverymethod,disc_facility,st_teff,st_rad,st_mass,st_spectype,sy_dist,ra,dec,sy_pnum,sy_snum,pl_rade_reflink,pl_bmassprov'
const EXO_URL = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=${encodeURIComponent(`select ${COLS} from pscomppars`)}`

/** Naked-eye stars (magnitude 6.5 or brighter) and everything within 25 parsecs. */
export function parseHyg(csv: string): Star[] {
  const out: Star[] = []
  for (const r of parseCsv(csv)) {
    const pc = num(r.dist), mag = num(r.mag), ra = num(r.ra), dec = num(r.dec)
    if (pc === undefined || mag === undefined || ra === undefined || dec === undefined) continue
    if (!(pc > 0 && pc < 100000) || !(mag <= 6.5 || pc <= 25)) continue
    const bf = r.bf?.trim().replace(/\s+/g, ' ')
    const name = r.proper || bf || r.gl || (r.hip && `HIP ${r.hip}`) || (r.hd && `HD ${r.hd}`) || `HYG ${r.id}`
    const s: Star = { id: `hyg-${r.id}`, name: name.trim(), ra: round(ra * 15, 5), dec: round(dec, 5), pc: round(pc, 4), mag }
    if (r.spect) s.spect = r.spect
    if (r.con) s.con = r.con
    if (num(r.ci) !== undefined) s.ci = num(r.ci)
    if (r.proper) s.proper = true
    out.push(s)
  }
  return out
}

export function parseExoplanets(csv: string): Planet[] {
  const out: Planet[] = []
  for (const r of parseCsv(csv)) {
    const pc = num(r.sy_dist), ra = num(r.ra), dec = num(r.dec)
    if (!pc || ra === undefined || dec === undefined) continue
    const days = num(r.pl_orbper), mass = num(r.st_mass)
    let orbitAu = num(r.pl_orbsmax), orbitCalculated: boolean | undefined
    if (!orbitAu && days && mass) {
      orbitAu = round(Math.cbrt(mass * (days / 365.25) ** 2), 5) // Kepler's third law
      orbitCalculated = true
    }
    const p: Partial<Planet> = {
      name: r.pl_name, host: r.hostname, ra: round(ra, 5), dec: round(dec, 5), pc: round(pc, 4),
      radiusEarths: num(r.pl_rade), massEarths: num(r.pl_bmasse), days, orbitAu, orbitCalculated, ecc: num(r.pl_orbeccen), tempK: num(r.pl_eqt),
      year: r.disc_year || undefined, method: r.discoverymethod || undefined, facility: r.disc_facility || undefined,
      radiusCalculated: (r.pl_rade_reflink ?? '').includes('CALCULATED') || undefined,
      massCalculated: (r.pl_bmassprov ?? '').includes('M-R') || undefined,
      starTemp: num(r.st_teff), starRadius: num(r.st_rad), starMass: mass, starType: r.st_spectype || undefined,
      planets: num(r.sy_pnum), stars: num(r.sy_snum),
    }
    for (const k of Object.keys(p) as (keyof Planet)[]) if (p[k] === undefined) delete p[k]
    out.push(p as Planet)
  }
  return out
}

/** Planet-hosting stars that are also in the star catalogue, by position and distance. */
export function matchHosts(planets: Planet[], stars: Star[]): Map<string, Star> {
  const out = new Map<string, Star>()
  const seen = new Set<string>(), used = new Set<Star>()
  for (const p of planets) {
    if (seen.has(p.host)) continue
    seen.add(p.host)
    // Nearby stars drift noticeably between the catalogues' dates, so allow them more room.
    const room = p.pc < 10 ? 0.08 : 0.03
    let best: Star | undefined, bestSep = room
    for (const s of stars) {
      if (Math.abs(s.dec - p.dec) > room || Math.abs(s.pc / p.pc - 1) > 0.15 || used.has(s)) continue
      const dra = (((s.ra - p.ra + 540) % 360) - 180) * Math.cos((p.dec * Math.PI) / 180)
      const sep = Math.hypot(dra, s.dec - p.dec)
      if (sep < bestSep) { best = s; bestSep = sep }
    }
    if (best) { out.set(p.host, best); used.add(best) }
  }
  return out
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [hyg, exo] = await Promise.all([getText(HYG_URL), getText(EXO_URL)])
  const stars = parseHyg(hyg), planets = parseExoplanets(exo)
  if (stars.length < 5000 || planets.length < 5000) throw new Error(`too little data: ${stars.length} stars, ${planets.length} planets`)
  const hosts = matchHosts(planets, stars)
  for (const [host, star] of hosts) star.host = host
  const accessed = new Date().toISOString().slice(0, 10)
  writeFileSync('public/data/stars.json', JSON.stringify({ accessed, stars }))
  // Star details repeat for every planet of a system, so keep them on the first one only.
  const first = new Set<string>()
  for (const p of planets) {
    if (first.has(p.host)) for (const k of ['starTemp', 'starRadius', 'starMass', 'starType', 'planets', 'stars'] as const) delete p[k]
    first.add(p.host)
  }
  writeFileSync('public/data/exoplanets.json', JSON.stringify({ accessed, planets }))
  console.log(`${stars.length} stars, ${planets.length} planets in ${first.size} systems, ${hosts.size} matched`)
}

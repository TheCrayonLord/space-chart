import type { SatRec } from 'satellite.js'
import { add } from '../core/frames'
import type { Fact, SpaceObject, Vec3 } from '../core/types'
import { formatNumber } from '../core/units'
import { helio } from './solar'
import { Body } from 'astronomy-engine'
import { epochMs, frameFor, propagateTo, toSatrec, type OmmRecord } from './satellite-math'
import { SAT_TYPES, sorter, type Groups } from './satellite-groups'
export type { OmmRecord } from './satellite-math'

export interface PackedSatellites { generated: string; rows: (string | number)[][]; groups?: Groups }
export interface SatelliteSet { epoch: Date; records: OmmRecord[]; origin: 'saved' | 'live'; groups?: Groups }

const FIELDS = ['OBJECT_NAME', 'NORAD_CAT_ID', 'OBJECT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION',
  'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT'] as const
export const LIVE_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json'
const SAVED_FRESH_MS = 3 * 86400000
const LIVE_REUSE_MS = 6 * 3600000

export const pack = (rows: OmmRecord[]): (string | number)[][] => rows.map((r) => FIELDS.map((f) => r[f]))
export const unpack = (p: PackedSatellites): OmmRecord[] =>
  p.rows.map((row) => Object.fromEntries(FIELDS.map((f, k) => [f, row[k]])) as unknown as OmmRecord)

let live: { at: number; set: SatelliteSet } | null = null
export const resetSatelliteCache = () => { live = null }

export async function fetchLive(fetchFn: typeof fetch, timeoutMs = 45000): Promise<OmmRecord[]> {
  const r = await fetchFn(LIVE_URL, { signal: AbortSignal.timeout(timeoutMs) })
  if (!r.ok) throw new Error(`CelesTrak answered ${r.status}`)
  const records = (await r.json()) as OmmRecord[]
  if (!Array.isArray(records) || records.length < 1000) throw new Error('CelesTrak sent too little data')
  return records
}

export async function loadSatellites(now: Date, fetchFn: typeof fetch = fetch): Promise<SatelliteSet> {
  const res = await fetchFn(`${import.meta.env?.BASE_URL ?? '/'}data/satellites.json`)
  if (!res.ok) throw new Error('Saved satellite data is missing')
  const saved = (await res.json()) as PackedSatellites
  const savedSet: SatelliteSet = { epoch: new Date(saved.generated), records: unpack(saved), origin: 'saved', groups: saved.groups }
  if (now.getTime() - savedSet.epoch.getTime() <= SAVED_FRESH_MS) return savedSet
  if (live && Math.abs(now.getTime() - live.at) < LIVE_REUSE_MS) return live.set
  const stored = await readStored(now)
  if (stored) { live = { at: stored.at, set: { ...stored.set, groups: saved.groups } }; return live.set }
  try {
    const records = await fetchLive(fetchFn)
    live = { at: now.getTime(), set: { epoch: now, records, origin: 'live', groups: saved.groups } }
    void writeStored({ generated: now.toISOString(), rows: pack(records) })
    return live.set
  } catch (e) {
    console.warn('Using saved satellites:', e)
    return savedSet
  }
}

// The browser's own cache keeps live data between visits, so we ask CelesTrak at most every 6 hours.
const STORE = 'space-chart-satellites', KEY = 'https://space-chart.invalid/live'
async function readStored(now: Date) {
  try {
    if (typeof caches === 'undefined') return null
    const hit = await (await caches.open(STORE)).match(KEY)
    if (!hit) return null
    const p = (await hit.json()) as PackedSatellites
    const at = Date.parse(p.generated)
    if (!(Math.abs(now.getTime() - at) < LIVE_REUSE_MS)) return null
    return { at, set: { epoch: new Date(at), records: unpack(p), origin: 'live' as const } }
  } catch { return null }
}
async function writeStored(p: PackedSatellites) {
  try {
    if (typeof caches !== 'undefined') await (await caches.open(STORE)).put(KEY, new Response(JSON.stringify(p)))
  } catch { /* private browsing: fine without it */ }
}

const recs = new WeakMap<OmmRecord, { rec: SatRec; epoch: number }>()
/** Earth-centred ecliptic km, or null when the tracking data is too old for this date. */
export function satellitePosition(r: OmmRecord, t: Date): Vec3 | null {
  let s = recs.get(r)
  if (!s) recs.set(r, (s = { rec: toSatrec(r), epoch: epochMs(r) }))
  return propagateTo(s.rec, s.epoch, t, frameFor(t))
}

const KNOWN: Record<number, { id: string; name: string; aliases: string[]; importance: number; kind: 'station' | 'satellite' }> = {
  25544: { id: 'iss', name: 'International Space Station', aliases: ['ISS', 'ISS (ZARYA)'], importance: 0.87, kind: 'station' },
  48274: { id: 'tiangong', name: 'Tiangong Space Station', aliases: ['CSS (TIANHE)', 'Tianhe', 'Chinese Space Station'], importance: 0.8, kind: 'station' },
  20580: { id: 'hubble', name: 'Hubble Space Telescope', aliases: ['HST'], importance: 0.81, kind: 'satellite' },
}
export const satelliteId = (norad: number) => KNOWN[norad]?.id ?? `sat-${norad}`

export function launchYear(objectId: string): string | null {
  return /^(\d{4})-\d{3}/.exec(objectId)?.[1] ?? null
}

export function satelliteObjects(records: OmmRecord[], accessed = new Date().toISOString().slice(0, 10), groups: Groups = {}): SpaceObject[] {
  const sort = sorter(groups)
  return records.map((r): SpaceObject => {
    const k = KNOWN[r.NORAD_CAT_ID]
    const type = SAT_TYPES.find((x) => x.id === (r.NORAD_CAT_ID === 20580 ? 'science' : sort(r)))!
    return {
      id: satelliteId(r.NORAD_CAT_ID), name: k?.name ?? r.OBJECT_NAME, aliases: k?.aliases, kind: k?.kind ?? 'satellite', parentId: 'earth',
      importance: k?.importance ?? 0.05, color: type.color, satType: type.id, viewKm: 500, orbitPeriodDays: 1 / r.MEAN_MOTION,
      aroundEarth: (t) => satellitePosition(r, t),
      position: (t) => { const p = satellitePosition(r, t); return p && add(helio(Body.Earth, t), p) },
      get facts(): Fact[] {
        return [
          { label: 'Purpose', value: type.one },
          { label: 'Launch year', value: launchYear(r.OBJECT_ID) ?? 'Not known' },
          { label: 'Circles Earth every', value: `${formatNumber(1440 / r.MEAN_MOTION)} minutes` },
          { label: 'Orbit tilt', value: `${r.INCLINATION.toFixed(1)}°` },
          { label: 'Catalogue number', value: String(r.NORAD_CAT_ID) },
        ]
      },
      get sources() {
        return [{ title: 'Orbit: CelesTrak', url: `https://celestrak.org/NORAD/elements/gp.php?CATNR=${r.NORAD_CAT_ID}&FORMAT=json-pretty`, accessed }]
      },
    }
  })
}

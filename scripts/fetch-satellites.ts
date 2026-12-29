import { readFileSync, writeFileSync } from 'node:fs'
import { GROUP_SOURCES, sorter, type Groups } from '../src/catalog/satellite-groups'
import { LIVE_URL, pack, type OmmRecord, type PackedSatellites } from '../src/catalog/satellites'
import { assertSatellites } from './validate'

const FILE = 'public/data/satellites.json'
const r = await fetch(LIVE_URL, { signal: AbortSignal.timeout(90000) })
if (!r.ok) throw new Error(`CelesTrak answered ${r.status}`)
const rows = (await r.json()) as OmmRecord[]
assertSatellites(rows)

// What each satellite is for changes slowly, so an earlier list is fine if one cannot be fetched today.
let before: Groups = {}
try { before = (JSON.parse(readFileSync(FILE, 'utf8')) as PackedSatellites).groups ?? {} } catch { /* first run */ }
const groups: Groups = {}
for (const [type, names] of GROUP_SOURCES) {
  const ids = new Set<number>()
  let whole = true
  for (const name of names) {
    try {
      const g = await fetch(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${name}&FORMAT=json`, { signal: AbortSignal.timeout(30000) })
      if (!g.ok) throw new Error(String(g.status))
      for (const x of (await g.json()) as OmmRecord[]) ids.add(x.NORAD_CAT_ID)
    } catch (e) { whole = false; console.warn(`Using the earlier ${name} list:`, e) }
  }
  if (!whole) before[type]?.forEach((n) => ids.add(n))
  groups[type] = [...ids].sort((a, b) => a - b)
}
writeFileSync(FILE, JSON.stringify({ generated: new Date().toISOString(), rows: pack(rows), groups } satisfies PackedSatellites))
const sort = sorter(groups), count: Record<string, number> = {}
for (const x of rows) count[sort(x)] = (count[sort(x)] ?? 0) + 1
console.log(`${rows.length} satellites saved`, count)

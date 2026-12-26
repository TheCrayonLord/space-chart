import { writeFileSync } from 'node:fs'
import { LIVE_URL, pack, type OmmRecord } from '../src/catalog/satellites'
import { assertSatellites } from './validate'

const r = await fetch(LIVE_URL, { signal: AbortSignal.timeout(90000) })
if (!r.ok) throw new Error(`CelesTrak answered ${r.status}`)
const rows = (await r.json()) as OmmRecord[]
assertSatellites(rows)
writeFileSync('public/data/satellites.json', JSON.stringify({ generated: new Date().toISOString(), rows: pack(rows) }))
console.log(`${rows.length} satellites saved`)

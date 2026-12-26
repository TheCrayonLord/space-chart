import { readFileSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import { loadSatellites, resetSatelliteCache, satelliteObjects, satellitePosition, unpack, type PackedSatellites } from '../src/catalog/satellites'
import { norm } from '../src/core/frames'

const packed: PackedSatellites = JSON.parse(readFileSync('public/data/satellites.json', 'utf8'))
const small: PackedSatellites = { ...packed, rows: packed.rows.filter((r) => r[1] === 25544 || r[1] === 20580 || r[1] === 48274) }
const records = unpack(small)
const iss = records.find((r) => r.NORAD_CAT_ID === 25544)!
const epoch = new Date(iss.EPOCH + 'Z')
const later = (d: number) => new Date(Date.parse(small.generated) + d * 86400000)
const ok = (body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 })
const server = (live: () => Response | Promise<Response>) =>
  vi.fn(async (u: RequestInfo | URL) => (String(u).includes('celestrak') ? live() : ok(small))) as unknown as typeof fetch
const liveCalls = (f: typeof fetch) => vi.mocked(f).mock.calls.filter((c) => String(c[0]).includes('celestrak')).length

beforeEach(() => resetSatelliteCache())

test('the ISS is at its real height', () => {
  const h = norm(satellitePosition(iss, epoch)!) - 6371
  expect(h).toBeGreaterThan(350); expect(h).toBeLessThan(460)
})
test('hidden more than 7 days from the tracking data', () => {
  expect(satellitePosition(iss, new Date(+epoch + 7.1 * 86400000))).toBeNull()
  expect(satellitePosition(iss, new Date(+epoch - 7.1 * 86400000))).toBeNull()
})
test('fresh saved data needs no live request', async () => {
  const f = server(() => ok(records))
  expect((await loadSatellites(later(2), f)).origin).toBe('saved'); expect(liveCalls(f)).toBe(0)
})
test('old saved data fetches live once and reuses it for 6 hours', async () => {
  const many = Array.from({ length: 10001 }, () => iss)
  const f = server(() => ok(many))
  expect((await loadSatellites(later(4), f)).origin).toBe('live')
  expect((await loadSatellites(later(4.2), f)).origin).toBe('live')
  expect(liveCalls(f)).toBe(1)
})
test('a failing live source keeps the saved satellites', async () => {
  for (const bad of [() => new Response('no', { status: 500 }), () => ok('<html>busy</html>'), () => ok([]), () => Promise.reject(new Error('offline'))]) {
    resetSatelliteCache()
    const s = await loadSatellites(later(4), server(bad))
    expect(s.origin).toBe('saved'); expect(s.records).toHaveLength(3)
  }
})
test('well-known craft get friendly ids', () => {
  expect(satelliteObjects(records).map((o) => o.id).sort()).toEqual(['hubble', 'iss', 'tiangong'])
})

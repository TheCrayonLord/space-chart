import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { samplePosition, type SolarData } from '../src/catalog/probes'
import { AU_KM } from '../src/core/units'
import { norm } from '../src/core/frames'
import { dateToJd } from '../src/core/kepler'
import type { Vec3 } from '../src/core/types'

const day = 86400000
const t0 = new Date('2026-01-01T00:00:00Z')
const j = dateToJd(t0)
const track = { jd: [j, j + 10, j + 20], pos: [[0, 0, 0], [864000, 0, 0], [1728000, 0, 0]] as Vec3[], vel: [[1, 0, 0], [1, 0, 0], [1, 0, 0]] as Vec3[] }

test('samples are returned exactly and interpolated smoothly', () => {
  expect(samplePosition(track, new Date(+t0 + 10 * day))![0]).toBeCloseTo(864000, 0)
  expect(Math.abs(samplePosition(track, new Date(+t0 + 5 * day))![0] - 432000)).toBeLessThan(1)
})
test('no position outside the data', () => {
  expect(samplePosition(track, new Date(+t0 - day))).toBeNull()
  expect(samplePosition(track, new Date(+t0 + 21 * day))).toBeNull()
})
test('Voyager 1 matches JPL on 2026-12-26', () => {
  const data: SolarData = JSON.parse(readFileSync('public/data/solar.json', 'utf8'))
  // The daily refresh moves the covered dates along, so once 2026 drops out check that Voyager is still on its way.
  const p = samplePosition(data.tracks['voyager-1'], new Date('2026-12-26T00:00:00Z'))
  if (p) expect(norm(p) / AU_KM).toBeCloseTo(172.76, 2)
  else expect(norm(data.tracks['voyager-1'].pos[0]) / AU_KM).toBeGreaterThan(172.76)
})

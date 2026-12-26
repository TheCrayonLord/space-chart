import { expect, test } from 'vitest'
import { MOONS, DWARFS, PROBES } from '../src/catalog/probes'
import { assertSatellites, assertSolar } from '../scripts/validate'

const el = { a: 1, e: 0, i: 0, om: 0, w: 0, ma: 0, epochJd: 1, periodDays: 1 }
const good = () => ({
  generated: '2026-12-26',
  elements: Object.fromEntries([...MOONS, ...DWARFS].map((m) => [m.id, { ...el }])),
  tracks: Object.fromEntries(PROBES.map((p) => [p.id, { jd: [1, 2], pos: [[0, 0, 0], [1, 1, 1]], vel: [[0, 0, 0], [0, 0, 0]] }])),
})
test('accepts complete data', () => expect(() => assertSolar(good())).not.toThrow())
test('rejects a missing moon or a broken number', () => {
  const a = good(); delete a.elements.titan
  expect(() => assertSolar(a)).toThrow(/titan/)
  const b = good(); b.elements.io.a = NaN
  expect(() => assertSolar(b)).toThrow(/io/)
  const c = good(); c.tracks['voyager-1'].pos[1][2] = Infinity
  expect(() => assertSolar(c)).toThrow(/voyager-1/)
})
test('rejects a suspiciously small satellite list', () => expect(() => assertSatellites([])).toThrow())

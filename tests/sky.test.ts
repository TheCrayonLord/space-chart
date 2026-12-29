import { expect, test } from 'vitest'
import { Body, Observer, SearchRiseSet } from 'astronomy-engine'
import { moonTonight, nightFor, planetsTonight } from '../src/core/sky'

const denver = { lat: 39.74, lon: -104.99 }, now = new Date('2026-12-29T19:00:00Z') // midday in Denver
const min = 60000
test('the night runs from dusk to dawn', () => {
  const n = nightFor(denver, now)!
  const set = SearchRiseSet(Body.Sun, new Observer(39.74, -104.99, 0), -1, now, 1)!.date, rise = SearchRiseSet(Body.Sun, new Observer(39.74, -104.99, 0), 1, now, 1)!.date
  expect(+n.start - +set).toBeGreaterThan(20 * min); expect(+n.start - +set).toBeLessThan(40 * min)
  expect(+rise - +n.end).toBeGreaterThan(20 * min); expect(+rise - +n.end).toBeLessThan(40 * min)
})
test('at night it starts now; in a polar summer there is none', () => {
  const late = new Date('2026-12-30T05:00:00Z')
  expect(+nightFor(denver, late)!.start).toBe(+late)
  expect(nightFor({ lat: 78, lon: 15 }, new Date('2027-06-20T12:00:00Z'))).toBeNull()
  const polar = nightFor({ lat: 85, lon: 15 }, now)!
  expect(+polar.end - +polar.start).toBeLessThanOrEqual(86400000)
})
test('planets are up when they should be', () => {
  const n = nightFor(denver, now)!, p = planetsTonight(denver, n), get = (id: string) => p.find((x) => x.id === id)
  // Venus is a morning object now; Jupiter, near opposition, is up most of the night.
  expect(+n.end - +get('venus')!.to).toBeLessThan(11 * min); expect(get('venus')!.eye).toBe('Very bright')
  expect(+get('jupiter')!.to - +get('jupiter')!.from).toBeGreaterThan(8 * 3600000)
  expect(get('neptune')!.eye).toMatch(/telescope/)
  for (const x of p) { expect(+x.best).toBeGreaterThanOrEqual(+x.from); expect(+x.best).toBeLessThanOrEqual(+x.to); expect(x.up).toBeGreaterThan(4); expect(x.up).toBeLessThanOrEqual(90) }
  expect(p.map((x) => x.id)).not.toContain('earth')
})
test('moon phases have their usual names', () => {
  const at = (d: string) => moonTonight(denver, { start: new Date(d), end: new Date(+new Date(d) + 3600000) })
  expect(at('2027-01-22T06:00:00Z').name).toBe('Full Moon'); expect(at('2027-01-22T06:00:00Z').lit).toBeGreaterThan(98)
  expect(at('2027-01-07T20:00:00Z').name).toBe('New Moon')
  expect(at('2027-01-15T20:00:00Z').name).toBe('First quarter')
})

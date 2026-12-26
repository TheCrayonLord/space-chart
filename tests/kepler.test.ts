import { expect, test } from 'vitest'
import { conicPeriodDays, conicToVec, elementsToVec, trueAnomaly } from '../src/core/kepler'
import { norm, raDecToEcliptic, sub } from '../src/core/frames'
import { AU_KM } from '../src/core/units'

test('true anomaly matches JPL Horizons for the Moon on 2026-12-26', () => {
  expect(trueAnomaly(0.07456450722719127, 24.45374092787445)).toBeCloseTo(28.31440451499163, 6)
})
test('very stretched orbits stay finite', () => {
  for (let m = 0; m < 360; m += 5) expect(trueAnomaly(0.95, m)).not.toBeNaN()
})
test('90 degrees RA lies below the ecliptic by the obliquity', () => {
  expect(raDecToEcliptic(90, 0, 1)[2]).toBeCloseTo(-0.39777716, 6)
})
test('a circular orbit returns to its start after one period', () => {
  const el = { a: 1000, e: 0, i: 0, om: 0, w: 0, ma: 0, epochJd: 2461400.5, periodDays: 1 }
  const t0 = new Date(Date.parse('2026-12-26T00:00:00Z') - 69184) // epochs are dynamical time
  const v = elementsToVec(el, new Date(+t0 + 86400000 / 4))
  expect(v[0]).toBeCloseTo(0, 3); expect(v[1]).toBeCloseTo(1000, 3)
  expect(elementsToVec(el, new Date(+t0 + 86400000))[0]).toBeCloseTo(1000, 3)
})
test('sun orbits work for returning and one-way visitors', () => {
  const base = { q: AU_KM, i: 10, om: 20, w: 30, tp: 2461400.5 }
  const at = (d: number) => new Date(Date.parse('2026-12-26T00:00:00Z') - 69184 + d * 86400000)
  for (const e of [0, 0.5, 0.97, 1.2, 3.3]) {
    expect(norm(conicToVec({ ...base, e }, at(0)))).toBeCloseTo(AU_KM, -1)
    expect(norm(conicToVec({ ...base, e }, at(200)))).toBeCloseTo(norm(conicToVec({ ...base, e }, at(-200))), -1)
    // speed at closest approach: v² = GM(1+e)/q
    const v = norm(sub(conicToVec({ ...base, e }, at(0.001)), conicToVec({ ...base, e }, at(-0.001)))) / 172.8
    expect(v).toBeCloseTo(Math.sqrt((1.32712440018e11 * (1 + e)) / AU_KM), 1)
  }
  expect(conicPeriodDays({ ...base, e: 0 })).toBeCloseTo(365.26, 1)
})

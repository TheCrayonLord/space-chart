import { expect, test } from 'vitest'
import { AU_KM, LY_KM, formatDistance, formatLightTime, pickScale } from '../src/core/units'

test('distances use km, AU then light-years', () => {
  expect(formatDistance(408)).toBe('408 km')
  expect(formatDistance(384400)).toBe('384,400 km')
  expect(formatDistance(5.2 * AU_KM)).toBe('5.2 AU')
  expect(formatDistance(4.2 * LY_KM)).toBe('4.2 ly')
  expect(formatDistance(2.5e6 * LY_KM)).toBe('2.5 million ly')
  expect(formatDistance(NaN)).toBe('Not known')
})
test('light time', () => {
  expect(formatLightTime(AU_KM)).toBe('8.3 light-minutes')
  expect(formatLightTime(LY_KM)).toBe('1 light-year')
})
test('scale bar picks a round value that fits', () => {
  expect(pickScale(1000, 200)).toEqual({ km: 200000, px: 200, label: '200,000 km' })
  expect(pickScale(AU_KM / 100, 180).label).toBe('1 AU')
  for (let e = -3; e < 22; e += 0.37) {
    const s = pickScale(10 ** e, 180)
    expect(s.px).toBeGreaterThan(20)
    expect(s.px).toBeLessThanOrEqual(180.0001)
  }
})

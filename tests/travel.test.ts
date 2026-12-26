import { expect, test } from 'vitest'
import { formatDuration, travelFacts } from '../src/core/travel'
import { AU_KM, LY_KM } from '../src/core/units'
import { clipSegment } from '../src/render/ruler'

test('durations read naturally', () => {
  expect(formatDuration(1.5)).toBe('1.5 hours'); expect(formatDuration(1)).toBe('1 hour'); expect(formatDuration(0.5)).toBe('30 minutes')
  expect(formatDuration(24 * 18)).toBe('18 days'); expect(formatDuration(24 * 365.25 * 19)).toBe('19 years')
  expect(formatDuration(24 * 365.25 * 75000)).toBe('75,000 years')
})
test('travel times fit the distance', () => {
  expect(travelFacts(384400)[0]).toEqual({ label: 'By airliner', value: '17.8 days non-stop' })
  expect(travelFacts(AU_KM).map((f) => f.label)).toEqual(['By airliner', "At Voyager 1's speed"])
  expect(travelFacts(4.2 * LY_KM)).toEqual([{ label: "At Voyager 1's speed", value: '74,500 years' }])
  expect(travelFacts(NaN)).toEqual([]); expect(travelFacts(300)).toEqual([])
})
test('the ruler line is cut where it passes behind the camera', () => {
  expect(clipSegment([0, 0, 1], [0, 0, 5], 0.1)).toEqual([[0, 0, 1], [0, 0, 5]])
  expect(clipSegment([0, 0, -1], [0, 0, -5], 0.1)).toBeNull()
  const c = clipSegment([0, 0, -1], [2, 0, 1], 0.5)!
  expect(c[0][2]).toBeCloseTo(0.5); expect(c[0][0]).toBeCloseTo(1.5); expect(c[1]).toEqual([2, 0, 1])
})

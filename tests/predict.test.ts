import { expect, test } from 'vitest'
import { coreSolarObjects } from '../src/catalog/solar'
import { comingUp, shiftDate, sunlight } from '../src/core/predict'

const get = (id: string) => coreSolarObjects().find((o) => o.id === id)!
const earth = get('earth')
const from = new Date('2026-12-26T18:00:00Z')
const on = (id: string, label: RegExp, t = from) => comingUp(get(id), earth, t).find((e) => label.test(e.label))?.date.toISOString().slice(0, 10)

test('predicted dates match published ones', () => {
  expect(on('mars', /opposite/i)).toBe('2027-02-19')
  expect(on('mars', /closest to earth/i)).toBe('2027-02-20')
  expect(on('mars', /closest to earth/i, new Date('2003-01-01T00:00:00Z'))).toBe('2003-08-27')
  expect(on('venus', /morning sky/i)).toBe('2027-01-03')
  expect(on('earth', /spring/i)).toBe('2027-03-20')
  expect(on('earth', /solar eclipse/i)).toBe('2027-02-06')
  expect(on('moon', /full moon/i)).toBe('2027-01-22')
})
test('every prediction is in the future, in order, and inside the dates the chart covers', () => {
  for (const o of coreSolarObjects()) for (const y of [1900, 1969, 2026, 2099]) {
    const t = new Date(Date.UTC(y, 11, 1)), list = comingUp(o, earth, t)
    list.forEach((e, k) => { expect(+e.date).toBeGreaterThan(+t); expect(+e.date).toBeLessThanOrEqual(Date.UTC(2100, 11, 31)); if (k) expect(+e.date).toBeGreaterThanOrEqual(+list[k - 1].date) })
  }
  expect(comingUp(get('sun'), earth, from)).toEqual([])
})
test('the Sun is overhead in the right place', () => {
  const june = sunlight('earth', earth.position(new Date('2026-06-21T12:00:00Z'))!, new Date('2026-06-21T12:00:00Z'))!
  expect(june.lat).toBeCloseTo(23.4, 0); expect(Math.abs(june.lon)).toBeLessThan(2)
  const six = new Date('2026-12-21T18:00:00Z'), dec = sunlight('earth', earth.position(six)!, six)!
  expect(dec.lat).toBeCloseTo(-23.4, 0); expect(dec.lon).toBeCloseTo(-90, -1)
  expect(sunlight('eris', [1, 0, 0], from)).toBeNull()
})
test('shifting a date keeps to real calendar days', () => {
  expect(shiftDate(new Date('2027-01-31T10:00:00Z'), 'month').toISOString()).toBe('2027-02-28T10:00:00.000Z')
  expect(shiftDate(new Date('2028-02-29T10:00:00Z'), 'year').toISOString()).toBe('2029-02-28T10:00:00.000Z')
  expect(shiftDate(new Date('2026-12-31T10:00:00Z'), 'day').toISOString()).toBe('2027-01-01T10:00:00.000Z')
})

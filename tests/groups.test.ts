import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { SAT_TYPES, sorter } from '../src/catalog/satellite-groups'
import { satelliteObjects, unpack } from '../src/catalog/satellites'

const d = JSON.parse(readFileSync('public/data/satellites.json', 'utf8')), all = satelliteObjects(unpack(d), '2026-12-29', d.groups)
const type = (n: string) => all.find((o) => o.name.startsWith(n))?.satType
test('well-known satellites land in the right type', () => {
  expect(all.find((o) => o.id === 'iss')!.satType).toBe('station'); expect(all.find((o) => o.id === 'hubble')!.satType).toBe('science')
  expect(type('STARLINK')).toBe('starlink'); expect(type('ONEWEB')).toBe('internet'); expect(sorter({ navigation: [7], high: [7] })({ NORAD_CAT_ID: 7, OBJECT_NAME: 'X' } as never)).toBe('navigation'); expect(type('NOAA')).toBe('weather'); expect(type('LANDSAT')).toBe('earth'); expect(type('GOES')).toBe('weather')
})
test('every type has members and most satellites are sorted', () => {
  for (const t of SAT_TYPES) expect(all.filter((o) => o.satType === t.id).length, t.id).toBeGreaterThan(5)
  expect(all.filter((o) => o.satType === 'other').length / all.length).toBeLessThan(0.2)
})
test('without lists, names still sort the big networks', () => {
  const s = sorter({}), r = unpack(d).find((x) => x.OBJECT_NAME.startsWith('STARLINK'))!
  expect(s(r)).toBe('starlink')
})

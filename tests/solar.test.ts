import { expect, test } from 'vitest'
import { coreSolarObjects } from '../src/catalog/solar'
import { Registry } from '../src/catalog/registry'
import { AU_KM } from '../src/core/units'
import { norm, sub } from '../src/core/frames'

const solar = new Registry(); solar.add(coreSolarObjects())
const d = (s: string) => new Date(s + 'T00:00:00Z')

test('Earth distance from the Sun', () => {
  expect(norm(solar.get('earth')!.position(d('2026-12-26'))!) / AU_KM).toBeCloseTo(0.9835, 2)
})
test('Moon stays within its real range', () => {
  for (let m = 1; m <= 12; m++) {
    const t = d(`2026-${String(m).padStart(2, '0')}-01`)
    const r = norm(sub(solar.get('moon')!.position(t)!, solar.get('earth')!.position(t)!))
    expect(r).toBeGreaterThan(356000); expect(r).toBeLessThan(407000)
  }
})
test('Earth stays in the ecliptic plane', () => {
  expect(Math.abs(solar.get('earth')!.position(d('2026-04-01'))![2]) / AU_KM).toBeLessThan(1e-3)
})

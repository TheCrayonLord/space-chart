import { expect, test } from 'vitest'
import { bodyAxes } from '../src/core/orientation'
import { coreSolarObjects } from '../src/catalog/solar'
import { mergeFacts } from '../src/content/facts'
import { fetchLive } from '../src/catalog/satellites'

const earth = coreSolarObjects().find((o) => o.id === 'earth')!
test('the right side of Earth faces the Sun at noon in every era', () => {
  for (const y of [1901, 1950, 1969, 1990, 2000, 2026, 2099]) {
    const t = new Date(Date.UTC(y, 6, 20, 12)), p = earth.position(t)!, { x, z } = bodyAxes('earth', t)!
    const dot = (a: number[]) => -(a[0] * p[0] + a[1] * p[1] + a[2] * p[2])
    const lon = (Math.atan2(-dot(z), dot(x)) * 180) / Math.PI // east positive
    expect(Math.abs(lon), String(y)).toBeLessThan(5)
  }
})
test('a story fact replaces the matching calculated one', () => {
  const f = (label: string) => ({ label, value: '1' })
  const labels = (a: string[], b: string[]) => mergeFacts(a.map(f), b.map(f)).map((x) => x.label)
  expect(labels(['Width', 'Circles the Sun every'], ['Year length', 'Day length'])).toEqual(['Width', 'Year length', 'Day length'])
  expect(labels(['Estimated temperature', 'Mass'], ['Average temperature'])).toEqual(['Mass', 'Average temperature'])
})
test('a silent satellite source gives up', async () => {
  const silent = ((_u: string, o: RequestInit) => new Promise((_r, no) => o.signal!.addEventListener('abort', () => no(new Error('timed out'))))) as unknown as typeof fetch
  await expect(fetchLive(silent, 50)).rejects.toThrow()
})

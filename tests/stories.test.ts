import { expect, test } from 'vitest'
import { DWARFS, MOONS, PROBES } from '../src/catalog/probes'
import { getStory, storyIds } from '../src/content/stories'
import { readFileSync } from 'node:fs'
import { starObjects, planetId } from '../src/catalog/stars'

const NEED = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'moon', 'iss', 'tiangong', 'hubble',
  ...[...MOONS, ...DWARFS, ...PROBES].map((x) => x.id), 'milky-way', 'lmc', 'smc', 'm31', 'm33', 'm51', 'm81', 'm82', 'm87', 'm101', 'm104',
  'r136a1', 'woh-g64', 's-doradus', 'sn-1987a', 'm31-star', 'm31-v1', 'ngc-604', 'm33-x7', 'm87-star', 'm51-uls-1b', '3c-273', 'ton-618', 'icarus', 'earendel']

test('every notable object has a sourced story', () => {
  for (const id of NEED) expect(getStory(id), id).toBeDefined()
  const seen = new Set<string>()
  for (const id of storyIds()) {
    const s = getStory(id)!
    expect(s.paragraphs.length, id).toBeGreaterThanOrEqual(2); expect(s.paragraphs.length, id).toBeLessThanOrEqual(4)
    for (const p of s.paragraphs) {
      const words = p.split(/\s+/).length
      expect(words, `${id}: ${p}`).toBeGreaterThanOrEqual(20); expect(words, id).toBeLessThanOrEqual(90)
      expect(seen.has(p), id).toBe(false); seen.add(p)
    }
    expect(s.sources.length, id).toBeGreaterThan(0)
    for (const x of s.sources) { expect(x.url, id).toMatch(/^https:\/\//); expect(x.accessed, id).toMatch(/^\d{4}-\d\d-\d\d$/) }
  }
})
test('stories about other solar systems point at real entries', () => {
  const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
  const exo = read('exoplanets')
  const ids = new Set([...starObjects(read('stars'), exo).map((o) => o.id), ...exo.planets.map((p: { name: string }) => planetId(p.name))])
  expect(storyIds().filter((id) => /^(exo-|star-|hyg-)/.test(id) && !ids.has(id))).toEqual([])
})
test('unproven things are labelled', () => {
  for (const id of ['m51-uls-1b', ...storyIds().filter((x) => x.startsWith('exomoon-'))]) expect(getStory(id)!.status, id).toMatch(/unconfirmed/i)
})

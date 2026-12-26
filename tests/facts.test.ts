import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { allFacts, liveFacts, summary } from '../src/content/facts'
import { coreSolarObjects } from '../src/catalog/solar'
import { solarDataObjects } from '../src/catalog/probes'
import { minorMoonObjects } from '../src/catalog/moons'
import { satelliteObjects, unpack } from '../src/catalog/satellites'
import { exoplanetObjects, starObjects } from '../src/catalog/stars'
import { smallBodyObjects } from '../src/catalog/smallbodies'
import { Registry } from '../src/catalog/registry'

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
const r = new Registry()
r.add(coreSolarObjects()); r.add(solarDataObjects(read('solar'), r)); r.add(minorMoonObjects(read('moons'), r))
r.add(satelliteObjects(unpack(read('satellites')))); r.add(starObjects(read('stars'), read('exoplanets')))
r.add(exoplanetObjects(read('exoplanets'), r)); r.add(smallBodyObjects(read('smallbodies')))
const t = new Date(read('satellites').generated)
const value = (id: string, label: RegExp, at = t) => liveFacts(r.get(id)!, r, at).find((f) => label.test(f.label))?.value

test('live facts', () => {
  expect(value('moon', /distance from earth/i)).toMatch(/^(3[5-9]\d|40\d),\d{3} km$/)
  expect(value('iss', /height/i)).toMatch(/^(3[5-9]|4[0-6])\d km$/)
  expect(value('voyager-1', /distance from earth/i)).toMatch(/^(17|18|19|2\d)\d AU$/)
})
test('no position is explained', () => {
  expect(JSON.stringify(liveFacts(r.get('voyager-1')!, r, new Date('1990-01-01')))).toContain('No position data for this date')
})
test('satellite sentence names its launch year', () => expect(summary(r.get('sat-900')!, r)).toContain('1964'))
test('every object: sourced, finite, and honest about gaps', () => {
  let n = 0, unknown = 0
  for (const o of r.all()) {
    n++
    const text = JSON.stringify(allFacts(o, r)) + summary(o, r)
    if (/NaN|undefined|null|Infinity/.test(text)) throw new Error(`${o.id}: ${text}`)
    if (text.includes('Not known')) unknown++
    if (o.id !== 'sun' && !o.sources.length) throw new Error(`${o.id} has no source`)
    if (!o.sources.every((s) => s.url.startsWith('https://') && /^\d{4}-\d\d-\d\d$/.test(s.accessed))) throw new Error(`${o.id} source`)
    if (o.kind === 'exoplanet' || o.kind === 'star' || o.id.startsWith('sb-')) {
      const p = o.position(t); if (!p || !p.every(Number.isFinite)) throw new Error(`${o.id} position`)
      if (o.kind === 'exoplanet' && Math.hypot(...p) < 1e12) throw new Error(`${o.id} is at the Sun`)
    }
  }
  expect(n).toBeGreaterThan(40000); expect(unknown).toBeGreaterThan(1000)
}, 30000)
test('all known planets and their moons are present', () => {
  const total = ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].reduce((a, p) => a + r.children(p).filter((o) => o.kind === 'moon').length, 0)
  expect(total).toBeGreaterThanOrEqual(460)
  expect(r.search('trappist-1 e')[0].kind).toBe('exoplanet')
  expect(r.search('halley')[0].name).toContain('Halley')
})

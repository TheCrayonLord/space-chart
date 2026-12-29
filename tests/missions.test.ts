import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { addMissions, toTrack, type MissionData } from '../src/catalog/missions'
import { samplePosition, solarDataObjects } from '../src/catalog/probes'
import { Registry } from '../src/catalog/registry'
import { coreSolarObjects } from '../src/catalog/solar'
import { journeyEvents, JOURNEYS } from '../src/content/journeys'
import { norm, sub } from '../src/core/frames'
import { jdToDate } from '../src/core/kepler'

const data: MissionData = JSON.parse(readFileSync('public/data/missions.json', 'utf8'))
const r = new Registry()
r.add(coreSolarObjects()); r.add(solarDataObjects(JSON.parse(readFileSync('public/data/solar.json', 'utf8')), r)); addMissions(data, (id) => r.get(id))
const day = (id: string, k: number) => jdToDate(data.missions[id].near[k].at).toISOString().slice(0, 10)

test('flybys happen on the days history records', () => {
  expect(day('voyager-1', 0)).toBe('1979-03-05'); expect(day('voyager-1', 1)).toBe('1980-11-12')
  expect(day('voyager-2', 2)).toBe('1986-01-24'); expect(day('voyager-2', 3)).toBe('1989-08-25')
  expect(day('new-horizons', 1)).toBe('2015-07-14'); expect(day('juno', 1)).toBe('2016-07-05'); expect(day('psyche', 0)).toBe('2026-05-15')
})
test('on the chart, each craft really is that close to the planet, and never inside it', () => {
  for (const [id, m] of Object.entries(data.missions)) for (const n of m.near) {
    const t = jdToDate(n.at), planet = r.get(n.body)!, km = norm(sub(r.get(id)!.position(t)!, planet.position(t)!))
    expect(Math.abs(km - n.km), `${id} ${n.body}`).toBeLessThan(n.km * 0.02 + 100); expect(km, id).toBeGreaterThan(planet.radiusKm!)
  }
})
test('Juno stays outside Jupiter for its whole mission', () => {
  const j = r.get('juno')!, p = r.get('jupiter')!
  for (let t = Date.UTC(2016, 6, 6); t < Date.UTC(2028, 7, 1); t += 3600000 * 5) { const d = new Date(t); expect(norm(sub(j.position(d)!, p.position(d)!))).toBeGreaterThan(p.radiusKm! * 0.99) }
})
test('journeys start at Earth and there are no jumps', () => {
  for (const [id, m] of Object.entries(data.missions)) {
    const t0 = jdToDate(m.jd[0] + 1e-4), tr = toTrack(m)
    expect(norm(sub(r.get(id)!.position(t0)!, r.get('earth')!.position(t0)!)), id).toBeLessThan(60000)
    expect(r.get(id)!.position(new Date(+t0 - 86400000)), id).toBeNull()
    for (let k = 1; k < m.jd.length; k++) {
      const mid = samplePosition(tr, jdToDate((m.jd[k] + m.jd[k - 1]) / 2))!, km = norm(sub(tr.pos[k], tr.pos[k - 1])), h = (m.jd[k] - m.jd[k - 1]) * 86400
      expect(km / h, `${id} ${k}`).toBeLessThan(250); expect(norm(sub(mid, tr.pos[k - 1])), id).toBeLessThan(250 * h)
    }
  }
})
test('every journey has moments, in order, inside its data', () => {
  expect(Object.keys(JOURNEYS).sort()).toEqual(Object.keys(data.missions).sort())
  for (const [id, m] of Object.entries(data.missions)) {
    const e = journeyEvents(r.get(id)!)
    expect(e[0].label).toBe('Launch'); expect(e.length).toBeGreaterThan(2)
    e.forEach((x, k) => { if (k) expect(+x.date, id).toBeGreaterThan(+e[k - 1].date); expect(r.get(id)!.position(x.date), `${id} ${x.label}`).not.toBeNull() })
    expect(m.near.length).toBeGreaterThan(0)
  }
})

import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { degreesLat, degreesLong, ecfToLookAngles, eciToEcf, eciToGeodetic, gstime, propagate } from 'satellite.js'
import { satellitePosition, satelliteObjects, unpack } from '../src/catalog/satellites'
import { toSatrec } from '../src/catalog/satellite-math'
import { groundPoint, lookFrom, nextPasses } from '../src/core/passes'

const records = unpack(JSON.parse(readFileSync('public/data/satellites.json', 'utf8')))
const iss = records.find((r) => r.NORAD_CAT_ID === 25544)!, rec = toSatrec(iss)
const start = new Date(iss.EPOCH + 'Z'), at = (min: number) => new Date(+start + min * 60000)
const pos = (t: Date) => satellitePosition(iss, t)
const RAD = Math.PI / 180, denver = { lat: 39.74, lon: -104.99 }
const height = (t: Date) => {
  const g = ecfToLookAngles({ latitude: denver.lat * RAD, longitude: denver.lon * RAD, height: 0 }, eciToEcf(propagate(rec, t)!.position as never, gstime(t)))
  return { up: g.elevation / RAD, az: g.azimuth / RAD }
}
test('ground point and sky angles agree with a separate library', () => {
  for (const m of [0, 17, 41, 300, 2000]) {
    const g = groundPoint(pos(at(m))!, at(m)), e = eciToGeodetic(propagate(rec, at(m))!.position as never, gstime(at(m)))
    expect(Math.abs(g.lat - degreesLat(e.latitude))).toBeLessThan(0.25)
    expect(Math.abs(((g.lon - degreesLong(e.longitude) + 540) % 360) - 180)).toBeLessThan(0.1)
    const l = lookFrom(denver, pos(at(m))!, at(m)), x = height(at(m))
    expect(Math.abs(l.up - x.up)).toBeLessThan(0.1); expect(Math.abs(((l.az - x.az + 540) % 360) - 180)).toBeLessThan(0.3)
  }
})
test('finds the same Space Station passes as a minute-by-minute check', () => {
  const found = nextPasses(pos, denver, start), expected: number[] = []
  if (found.kind !== 'passes') throw new Error(found.kind)
  for (let m = 1, was = height(start).up > 10; expected.length < found.passes.length && m < 4320; m += 0.25) { const is = height(at(m)).up > 10; if (is && !was) expected.push(+at(m)); was = is }
  expect(found.passes.length).toBeGreaterThan(2)
  found.passes.forEach((p, k) => {
    expect(Math.abs(+p.start - expected[k])).toBeLessThan(20000)
    expect(p.maxUp).toBeGreaterThan(10); expect(+p.end).toBeGreaterThan(+p.peak); expect(+p.end - +p.start).toBeLessThan(12 * 60000)
    expect(Math.abs(height(p.peak).up - p.maxUp)).toBeLessThan(0.2)
  })
})
test('fixed satellites are always up or never up; out-of-date ones say so', () => {
  const geo = records.find((r) => Math.abs(r.MEAN_MOTION - 1.0027) < 0.0005 && r.INCLINATION < 0.1 && r.ECCENTRICITY < 0.0005)!
  const p = (t: Date) => satellitePosition(geo, t), t0 = new Date(geo.EPOCH + 'Z'), g = groundPoint(p(t0)!, t0)
  expect(nextPasses(p, { lat: 10, lon: g.lon }, t0).kind).toBe('always')
  expect(nextPasses(p, { lat: 10, lon: g.lon > 0 ? g.lon - 180 : g.lon + 180 }, t0).kind).toBe('never')
  expect(nextPasses(pos, denver, at(60 * 24 * 30)).kind).toBe('nodata')
})
test('a full search is quick and satellites know their place around Earth', () => {
  const t = performance.now(); nextPasses(pos, { lat: 80, lon: 0 }, start)
  expect(performance.now() - t).toBeLessThan(1500)
  expect(satelliteObjects([iss])[0].aroundEarth!(start)).toEqual(pos(start))
})

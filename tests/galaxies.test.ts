import { expect, test } from 'vitest'
import { comovingKm, parseGalaxies } from '../scripts/build-galaxies'
import { LY_KM } from '../src/core/units'

const HEAD = 'Name;Type;RA;Dec;Const;MajAx;MinAx;PosAng;B-Mag;V-Mag;J-Mag;H-Mag;K-Mag;SurfBr;Hubble;Pax;Pm-RA;Pm-Dec;RadVel;Redshift;Cstar U-Mag;Cstar B-Mag;Cstar V-Mag;M;NGC;IC;Cstar Names;Identifiers;Common names;NED notes;OpenNGC notes;Sources'
const row = (n: string, type: string, z: string, m = '', common = '') =>
  `${n};${type};00:42:44.35;-41:16:08.6;And;10;5;35;;;;;;;Sb;;;;;${z};;;;${m};;;;;${common};;;`
test('distance from redshift', () => {
  expect(comovingKm(0)).toBe(0)
  const m = comovingKm(0.01) / LY_KM / 1e6
  expect(m).toBeGreaterThan(143); expect(m).toBeLessThan(145)
})
test('only galaxies with a usable distance survive', () => {
  const g = parseGalaxies([HEAD, row('NGC0224', 'G', '-0.001', '031', 'Andromeda'), row('NGC0598', 'G', '-0.0006'), row('IC0001', '**', '0.02'), row('NGC0010', 'G', '0.0227'), row('NGC0011', 'G', ''), row('NGC0012', 'G', '0.001')].join('\n'), new Set(['NGC0224']))
  expect(g.map((x) => x.name)).toEqual(['NGC 10'])
  expect(g[0].ra).toBeCloseTo(10.6848, 3); expect(g[0].dec).toBeCloseTo(-41.269, 3)
  expect(Object.values(g[0]).every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true)
})

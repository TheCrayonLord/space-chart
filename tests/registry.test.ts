import { expect, test } from 'vitest'
import { Registry } from '../src/catalog/registry'
import type { SpaceObject } from '../src/core/types'

const o = (id: string, name: string, importance = 0.1, parentId?: string): SpaceObject =>
  ({ id, name, kind: 'satellite', importance, parentId, position: () => [0, 0, 0], facts: [], sources: [] })

test('search ranks exact, then prefix, then contains, then importance', () => {
  const r = new Registry()
  r.add([o('a', 'Big Mars thing', 1), o('b', 'Marsian', 0.2), o('b2', 'Marsupial', 0.9), o('mars', 'Mars', 0.1)])
  expect(r.search('MARS').map((x) => x.id)).toEqual(['mars', 'b2', 'b', 'a'])
  expect(r.search('')).toEqual([]); expect(r.search('  - ')).toEqual([])
  expect(r.search('mars', 2)).toHaveLength(2)
})
test('search ignores punctuation; children are listed', () => {
  const r = new Registry(); r.add([o('m31', 'M31*'), o('k', 'Kepler-186 f', 0.1, 'm31')])
  expect(r.search('kepler 186f')[0].id).toBe('k')
  expect(r.children('m31').map((x) => x.id)).toEqual(['k'])
})

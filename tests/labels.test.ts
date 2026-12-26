import { expect, test } from 'vitest'
import { pick, placeLabels } from '../src/render/labels'

test('overlapping labels keep the more important one', () => {
  const s = placeLabels([{ id: 'a', x: 10, y: 10, w: 50, importance: 0.2 }, { id: 'b', x: 30, y: 12, w: 50, importance: 0.9 }, { id: 'c', x: 300, y: 12, w: 50, importance: 0.1 }])
  expect([...s].sort()).toEqual(['b', 'c'])
})
test('picking prefers notable objects, then the nearest, within reach', () => {
  const items = [{ id: 'sat', x: 100, y: 100, importance: 0.05 }, { id: 'iss', x: 106, y: 100, importance: 0.87 }, { id: 'sat2', x: 101, y: 100, importance: 0.05 }]
  expect(pick(items, 100, 100, 12)).toBe('iss')
  expect(pick(items.filter((i) => i.id !== 'iss'), 101, 100, 12)).toBe('sat2')
  expect(pick(items, 200, 200, 12)).toBeNull()
})

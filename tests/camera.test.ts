import { expect, test } from 'vitest'
import { cameraPosition, flight, kmPerPixel, toRender, zoom, type View } from '../src/core/camera'
import { norm, sub } from '../src/core/frames'
import { AU_KM, LY_KM } from '../src/core/units'
import type { Vec3 } from '../src/core/types'

const view = (focus: Vec3, distanceKm: number): View => ({ focus, distanceKm, yaw: 0.7, pitch: 0.4 })

test('nothing shakes 1,000 light-years away', () => {
  const v = view([1000 * LY_KM, 123, -456], 20000)
  const moved = sub(toRender([v.focus[0], v.focus[1] + 6000, v.focus[2]], v), toRender(v.focus, v))
  expect(Math.abs(moved[1] - 0.3)).toBeLessThan(0.001)
  expect(norm(toRender(v.focus, v))).toBeCloseTo(1, 9)
})
test('the camera sits at the chosen distance', () => {
  const v = view([AU_KM, 0, 0], 50000)
  expect(norm(sub(cameraPosition(v), v.focus))).toBeCloseTo(50000, 3)
  expect(kmPerPixel(v, 90, 1000)).toBeCloseTo(100, 6)
})
test('flights start and end exactly and pull back to show both ends', () => {
  const iss = view([AU_KM, 5000, 4000], 2), m87 = view([3e20, -4e20, 1e20], 1e17)
  const f = flight(iss, m87)
  expect(f(0)).toEqual(iss); expect(f(1)).toEqual(m87)
  expect(f(0.5).distanceKm).toBeGreaterThanOrEqual(norm(sub(m87.focus, iss.focus)) / 2)
  for (let s = 0; s <= 1; s += 0.01) {
    const v = f(s)
    expect([...v.focus, v.distanceKm, v.yaw, v.pitch].every(Number.isFinite)).toBe(true)
  }
})
test('flights turn the short way round', () => {
  const a = { ...view([0, 0, 0], 1), yaw: 3 }, b = { ...view([0, 0, 0], 1), yaw: -3 }
  expect(Math.abs(flight(a, b)(0.5).yaw)).toBeGreaterThan(3)
})
test('zoom stays between the surface and the far universe', () => {
  let v = view([0, 0, 0], 20000)
  for (let k = 0; k < 500; k++) v = zoom(v, 0.8, 7645)
  expect(v.distanceKm).toBe(7645)
  for (let k = 0; k < 500; k++) v = zoom(v, 1.3, 7645)
  expect(v.distanceKm).toBe(1e24)
})

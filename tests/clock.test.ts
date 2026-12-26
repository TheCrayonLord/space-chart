import { expect, test } from 'vitest'
import { Clock } from '../src/core/clock'

const T = Date.parse('2026-12-26T12:00:00Z')
const make = () => { let w = T; const c = new Clock(() => w); return { c, tick: (ms: number) => { w += ms } } }

test('runs at the chosen speed without jumping', () => {
  const { c, tick } = make()
  tick(1000); expect(+c.now()).toBe(T + 1000)
  c.setRate(60); expect(+c.now()).toBe(T + 1000)
  tick(1000); expect(+c.now()).toBe(T + 61000)
  c.setRate(-3600); tick(1000); expect(+c.now()).toBe(T + 61000 - 3600000)
})
test('pause, resume and reset', () => {
  const { c, tick } = make()
  c.pause(); tick(5000); expect(+c.now()).toBe(T)
  c.resume(); tick(1000); expect(+c.now()).toBe(T + 1000)
  c.setRate(86400); c.setDate(new Date('1950-01-01')); c.reset()
  expect(+c.now()).toBe(T + 6000); expect(c.rate).toBe(1); expect(c.paused).toBe(false)
})
test('dates are limited and nonsense is ignored', () => {
  const { c, tick } = make()
  c.setDate(new Date('1500-01-01')); expect(c.now().getUTCFullYear()).toBe(1900)
  c.setDate(new Date('2999-01-01')); expect(c.now().getUTCFullYear()).toBe(2100)
  c.setDate(new Date('nope')); expect(c.now().getUTCFullYear()).toBe(2100)
  c.setRate(604800); tick(1e9); expect(c.now().getUTCFullYear()).toBe(2100)
})

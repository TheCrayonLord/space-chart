import type { Clock } from '../core/clock'
import { h } from './dom'

const SPEEDS = [-604800, -86400, -3600, -120, -1, 1, 120, 3600, 86400, 604800]
const SPEED_NAMES: Record<number, string> = { 1: 'Real time', 120: '2 minutes a second', 3600: '1 hour a second', 86400: '1 day a second', 604800: '1 week a second' }

export function createTimeBar(root: HTMLElement, clock: Clock) {
  let typed = -1e9
  const step = (d: number) => () => {
    const k = SPEEDS.indexOf(clock.rate)
    clock.setRate(SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, k + d))])
    if (clock.paused) clock.resume()
    draw()
  }
  const play = h('button', { type: 'button', class: 'icon', onclick: () => { if (clock.paused) clock.resume(); else clock.pause(); draw() } })
  const speed = h('span', { class: 'speed', 'aria-live': 'polite' })
  const date = h('input', { type: 'datetime-local', min: '1900-01-01T00:00', max: '2100-12-31T00:00', 'aria-label': 'Date and time (UTC)',
    oninput: () => { typed = performance.now() }, onchange: () => { typed = performance.now(); if (date.value) { clock.setDate(new Date(date.value + 'Z')); draw() } } })
  const now = h('button', { type: 'button', class: 'now', title: 'Back to the present, in real time', onclick: () => { clock.reset(); draw() } }, 'Now')
  root.append(
    h('button', { type: 'button', class: 'icon', 'aria-label': 'Slower, or backwards', title: 'Slower, or backwards', onclick: step(-1) }, '«'), play,
    h('button', { type: 'button', class: 'icon', 'aria-label': 'Faster', title: 'Faster', onclick: step(1) }, '»'),
    speed, h('span', { class: 'when' }, date, h('span', { class: 'utc' }, 'UTC')), now)
  function draw() {
    play.textContent = clock.paused ? '▶' : '❚❚'
    play.setAttribute('aria-label', clock.paused ? 'Play' : 'Pause')
    speed.textContent = clock.paused ? 'Paused' : SPEED_NAMES[Math.abs(clock.rate)] + (clock.rate < 0 ? ', backwards' : '')
    speed.classList.toggle('usual', !clock.paused && clock.rate === 1)
    // Leave the field alone while someone is typing in it.
    if (document.activeElement !== date || performance.now() - typed > 4000) date.value = clock.now().toISOString().slice(0, 16)
  }
  draw()
  return draw
}

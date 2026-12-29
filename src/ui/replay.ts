import type { Clock } from '../core/clock'
import { journeyEvents, type Moment } from '../content/journeys'
import { norm } from '../core/frames'
import type { SpaceObject } from '../core/types'
import { AU_KM } from '../core/units'
import type { SpaceScene } from '../render/scene'
import { h } from './dom'

export const niceDay = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const HOLD_MS = 4200
const ease = (x: number) => x * x * (3 - 2 * x)
/** How far back to stand to see the Sun and a spacecraft together. */
export const overviewKm = (o: SpaceObject, t: Date) => Math.max(1.6 * AU_KM, norm(o.position(t) ?? [0, 0, 0]) * 1.25) * 2

interface Opt { scene: SpaceScene; clock: Clock; calm: () => boolean; begun: () => void; changed: () => void; ended: (id: string) => void; look: (o: SpaceObject, m: Moment) => void; room: () => number }
/** Plays a spacecraft's trip from launch to today, stopping to explain each big moment. */
export function createReplay(root: HTMLElement, opt: Opt) {
  const { scene, clock } = opt
  let o: SpaceObject | null = null, stops: Moment[] = [], at = 0, phase: 'fly' | 'hold' | 'wait' = 'hold', since = 0, lasts = 0, from = 0, playing = true
  let before = { at: 0, wall: 0, rate: 1, paused: false }, ownKm = 0, zoom = 1
  const title = h('strong'), date = h('span', { class: 'on' }), text = h('span')
  const live = h('div', { class: 'tour-text', 'aria-live': 'polite' }, title, text)
  const button = (name: string, onclick: () => void) => h('button', { type: 'button', onclick }, name)
  const back = button('Back', () => step(-1)), next = button('Next', () => step(1)), play = button('Pause', () => { playing = !playing; since = performance.now(); if (playing) from = +clock.now(); draw() })
  const look = button('Look closer', () => { const x = o!, m = stops[at]; close(); opt.look(x, m) })
  root.append(date, live, h('div', { class: 'tour-buttons' }, back, play, next, look, button('End', () => stop())))

  function draw() {
    const m = stops[at], moving = phase === 'fly'
    title.textContent = moving ? `${o!.name}: on the way` : `${o!.name}: ${m.label}`
    text.textContent = moving ? `Next: ${m.label.replace(/^./, (c) => c.toLowerCase())}.` : m.note ?? ''
    look.hidden = moving || !m.body
    play.textContent = playing ? 'Pause' : 'Play'
    play.hidden = opt.calm()
    back.hidden = at === 0
    next.textContent = at >= stops.length - 1 && !moving ? 'Finish' : 'Next'
  }
  function arrive() { phase = 'hold'; since = performance.now(); clock.setDate(stops[at].date); draw() }
  function depart() {
    at++; phase = 'fly'; since = performance.now(); from = +clock.now()
    const years = (+stops[at].date - from) / 3.156e10
    lasts = Math.min(9000, 2200 + 1700 * Math.sqrt(years))
    draw()
  }
  function step(d: number) {
    if (d > 0 && phase === 'fly') { arrive(); return }
    if (at + d >= stops.length) { stop(); return }
    if (d > 0 && playing && !opt.calm()) { depart(); return }
    at = Math.max(0, at + (d < 0 && phase === 'fly' ? -1 : d)); arrive()
  }
  function start(x: SpaceObject) {
    if (o) stop(true)
    const present = Date.now()
    before = { at: +clock.now(), wall: performance.now(), rate: clock.rate, paused: clock.paused }
    o = x; at = 0; playing = true; zoom = 1
    stops = journeyEvents(x)
    if (!stops.some((m) => Math.abs(+m.date - present) < 5 * 86400000)) stops.push({ date: new Date(present), label: 'Today', note: 'The faint line ahead is where it is heading.' })
    stops.sort((a, b) => +a.date - +b.date)
    // Stop at today: later dates are plans, which the tab lists.
    stops = stops.filter((m) => +m.date <= present + 5 * 86400000)
    clock.pause(); clock.setDate(stops[0].date)
    opt.begun()
    ownKm = overviewKm(x, stops[0].date) * opt.room()
    scene.pathId = scene.selectedId = x.id
    scene.goTo('sun', opt.calm(), ownKm, 0.95)
    root.hidden = false
    opt.changed()
    document.body.classList.add('touring', 'replaying')
    arrive()
  }
  function close() {
    if (!o) return
    o = null; scene.pathId = null
    root.hidden = true
    opt.changed()
    document.body.classList.remove('touring', 'replaying')
    clock.setDate(new Date(before.at + (before.paused ? 0 : (performance.now() - before.wall) * before.rate))); clock.setRate(before.rate)
    if (before.paused) clock.pause(); else clock.resume()
  }
  /** `quiet` when something else is about to take over the view. */
  function stop(quiet = false) { const id = o?.id; close(); if (id && !quiet) opt.ended(id) }
  function tick() {
    if (!o) return
    const now = performance.now()
    if (playing && !opt.calm() && !scene.flying) {
      if (phase === 'fly') {
        const s = Math.min(1, (now - since) / lasts), goal = +stops[at].date
        clock.setDate(new Date(from + (goal - from) * ease(s)))
        if (s >= 1) arrive()
      } else if (now - since > HOLD_MS && at < stops.length - 1) depart()
    } else if (scene.flying) since = now
    if (!scene.flying && scene.focusId === 'sun') {
      // Follow the trip outward, but keep any zooming the viewer does.
      if (ownKm) zoom *= scene.view.distanceKm / ownKm
      const want = overviewKm(o, clock.now()) * opt.room() * zoom
      scene.view = { ...scene.view, distanceKm: want }; ownKm = want
    } else if (scene.flying) ownKm = 0
    date.textContent = niceDay(clock.now())
  }
  return { start, stop, tick, get running() { return !!o } }
}

/** The part of a spacecraft's tab that lists its trip. */
export function journeySection(o: SpaceObject, opt: { replay: (o: SpaceObject) => void; look: (o: SpaceObject, m: Moment) => void }) {
  const list = journeyEvents(o)
  if (!list.length) return null
  const present = Date.now()
  return h('section', { class: 'ahead journey' }, h('h3', {}, 'The journey'),
    h('button', { type: 'button', class: 'fly', onclick: () => opt.replay(o) }, 'Replay the trip'),
    h('div', { class: 'dates' }, ...list.map((m) => h('button', { type: 'button', onclick: () => opt.look(o, m) },
      h('span', {}, m.label, m.note && h('span', { class: 'lit' }, m.note)), ' ', h('span', { class: 'on' }, niceDay(m.date), +m.date > present && h('span', { class: 'lit' }, 'planned'))))),
    h('p', { class: 'note' }, `Choose a moment to see where it was. The route is from NASA JPL${o.routeDate ? `, downloaded ${niceDay(new Date(o.routeDate))}` : ''}. Anything after that is a plan or a prediction.`))
}

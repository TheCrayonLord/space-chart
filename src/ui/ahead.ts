import type { Registry } from '../catalog/registry'
import { comingUp, hasPredictions, shiftDate, sunlight, type Event as Coming } from '../core/predict'
import { scale } from '../core/frames'
import { groundPoint, inSunlight, nextPasses, type Place } from '../core/passes'
import type { Fact, SpaceObject } from '../core/types'
import { h } from './dom'

const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const GIANTS = ['jupiter', 'saturn', 'uranus', 'neptune']

export const side = (v: number, a: string, b: string) => `${Math.abs(Math.round(v))}° ${v < 0 ? b : a}`
export function turnFacts(o: SpaceObject, t: Date): Fact[] {
  const p = o.position(t), s = p && sunlight(o.id, p, t)
  if (!s) return []
  return [
    { label: 'Sun is overhead at', value: `${side(s.lat, 'N', 'S')}, ${side(s.lon, 'E', 'W')}` },
    { label: 'Tilted to the Sun', value: Math.abs(s.lat) < 1 ? 'Neither pole just now' : `${s.lat > 0 ? 'North' : 'South'} pole, by ${Math.abs(Math.round(s.lat))}°` },
  ]
}

interface AheadOptions { registry: Registry; now: () => Date; setDate: (d: Date, realTime?: boolean) => void }
/** The "Looking ahead" part of a tab: what happens next, with buttons that move the clock there. */
export function createAhead(o: SpaceObject, opt: AheadOptions) {
  if (o.aroundEarth) return createPasses(o, o.aroundEarth, opt)
  if (!hasPredictions(o)) return null
  const earth = opt.registry.get('earth')!
  let list: Coming[] = [], from = 0, made = -1e9
  const turn = h('dl', { class: 'facts' }), dates = h('div', { class: 'dates' })
  const jump = (d: Date) => { opt.setDate(d); made = -1e9; tick() }
  function tick() {
    const t = opt.now()
    turn.replaceChildren(...turnFacts(o, t).flatMap((f) => [h('dt', {}, f.label), h('dd', {}, f.value)]))
    // Search again only once a date has passed or time went back, and at most once a second.
    const stale = +t < from || !list.length || +t >= +list[0].date || +t - from > 30 * 86400000
    if (!stale || performance.now() - made < 1000) return
    list = comingUp(o, earth, t); from = +t; made = performance.now()
    dates.replaceChildren(...list.map((e) => h('button', { type: 'button', onclick: () => jump(e.date) }, h('span', {}, e.label), ' ', h('span', { class: 'on' }, day(e.date)))))
  }
  const el = h('section', { class: 'ahead' }, h('h3', {}, 'Looking ahead'), turn, dates,
    h('div', { class: 'chips' }, h('span', {}, 'Move ahead'), ...(['day', 'month', 'year'] as const).map((b) => h('button', { type: 'button', onclick: () => jump(shiftDate(opt.now(), b)) }, `1 ${b}`))),
    GIANTS.includes(o.id) && h('p', { class: 'note' }, 'Its clouds drift, so spots and bands may not be exactly where the picture shows them.'))
  tick()
  return { el, tick }
}

const PLACE = 'space-chart-place'
function savedPlace(): Place | null {
  try { const p = JSON.parse(localStorage.getItem(PLACE) ?? 'null'); return p && valid(p) ? p : null } catch { return null }
}
const valid = (p: Place) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180
const time = (d: Date) => d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** The same for a satellite: where it is over Earth, and when it next crosses your sky. */
function createPasses(o: SpaceObject, at: NonNullable<SpaceObject['aroundEarth']>, opt: AheadOptions) {
  const earth = opt.registry.get('earth')!
  const sunAt = (t: Date) => scale(earth.position(t)!, -1)
  let place = savedPlace(), from = 0, until = 0, made = -1e9
  const now = h('dl', { class: 'facts' }), dates = h('div', { class: 'dates' }), say = h('p', { class: 'note', role: 'status' })
  const field = (label: string, max: number, value?: number) => h('input', { type: 'number', step: 'any', min: String(-max), max: String(max), value: value === undefined ? '' : String(value), required: true })
  const lat = field('Latitude', 90, place?.lat), lon = field('Longitude', 180, place?.lon)
  const use = (p: Place) => {
    place = p
    try { localStorage.setItem(PLACE, JSON.stringify(p)) } catch { /* private browsing: fine without it */ }
    made = -1e9; from = Infinity; tick()
  }
  const find = () => {
    const no = () => { say.textContent = 'Your device did not share a location. You can type your latitude and longitude instead.' }
    if (!navigator.geolocation) { no(); return }
    say.textContent = 'Finding your location…'
    navigator.geolocation.getCurrentPosition((g) => {
      const p = { lat: Number(g.coords.latitude.toFixed(2)), lon: Number(g.coords.longitude.toFixed(2)) }
      lat.value = String(p.lat); lon.value = String(p.lon); use(p)
    }, no, { timeout: 10000, maximumAge: 600000 })
  }
  const form = h('form', { class: 'place', onsubmit: (e: Event) => {
    e.preventDefault()
    const p = { lat: Number(lat.value), lon: Number(lon.value) }
    if (valid(p)) use(p)
  } }, h('div', { class: 'pair' }, h('label', {}, 'Latitude', lat), h('label', {}, 'Longitude', lon)), h('div', { class: 'pair' }, h('button', { type: 'submit', class: 'quiet' }, 'Show passes'), h('button', { type: 'button', class: 'quiet', onclick: find }, 'Use my location')))
  const jump = (d: Date, realTime = false) => { opt.setDate(d, realTime); tick() }

  function tick() {
    const t = opt.now(), p = at(t), g = p && groundPoint(p, t)
    const facts: Fact[] = p && g ? [
      { label: 'Directly above', value: `${side(g.lat, 'N', 'S')}, ${side(g.lon, 'E', 'W')}` },
      { label: 'In sunlight', value: inSunlight(p, sunAt(t)) ? 'Yes' : "No, in Earth's shadow" }] : []
    now.replaceChildren(...facts.flatMap((f) => [h('dt', {}, f.label), h('dd', {}, f.value)]))
    // Passes are for going outside to look, so they follow the real present, not the chart's clock.
    const real = new Date()
    if (!place || (+real >= from && +real < until) || performance.now() - made < 1000) return
    const r = nextPasses(at, place, real, sunAt)
    made = performance.now(); from = +real
    until = r.kind === 'passes' ? +r.passes[0].end : +real + 3600000
    const list = r.kind === 'passes' ? r.passes : []
    dates.replaceChildren(...list.map((x) => h('button', { type: 'button', onclick: () => jump(x.peak, true) },
      h('span', {}, `${x.from === x.to ? `in the ${x.from}` : `${x.from} to ${x.to}`}, ${Math.round(x.maxUp)}° high`.replace(/^./, (c) => c.toUpperCase()), x.lit && h('span', { class: 'lit' }, 'Dark sky, satellite in sunlight')),
      ' ', h('span', { class: 'on' }, time(x.peak)))))
    say.textContent = r.kind === 'always' ? 'It is always up in your sky.' : r.kind === 'never' ? 'It does not rise well above your horizon in the next 3 days.'
      : r.kind === 'nodata' ? 'The tracking data is too old to predict passes.'
      : `Times are the highest point of each pass, on your device's clock. 90° is straight overhead.${list.some((x) => x.lit) && o.kind !== 'station' ? ' Many satellites are too faint to see even in a dark sky.' : ''}`
  }
  const el = h('section', { class: 'ahead' }, h('h3', {}, 'Looking ahead'), now,
    h('h4', {}, 'When it passes over you'), form, dates, say,
    h('div', { class: 'chips' }, h('span', {}, 'Move ahead'), ...([['10 minutes', 10], ['1 hour', 60], ['1 day', 1440]] as const).map(([name, m]) => h('button', { type: 'button', onclick: () => jump(new Date(+opt.now() + m * 60000)) }, name))),
    h('p', { class: 'note' }, 'South and west are minus numbers. Your location stays on this device. Predictions reach about a week, because satellites drift and are steered.'))
  tick()
  return { el, tick }
}

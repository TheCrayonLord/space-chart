import type { Registry } from '../catalog/registry'
import { scale } from '../core/frames'
import { compass, lookFrom, nextPasses, type Pass, type Place } from '../core/passes'
import { lookAt, moonTonight, nightFor, planetsTonight, SKY_BODIES, type Night } from '../core/sky'
import type { SpaceObject } from '../core/types'
import { h } from './dom'
import { createPlaceForm, savedPlace } from './place'

const clockTime = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase())
const BRIGHT = ['iss', 'tiangong', 'hubble']
const STEP = 5 * 60000

/** What you can see from where you live tonight. It uses the real present, not the chart's clock. */
export function createTonight(root: HTMLElement, opt: { registry: Registry; go: (id: string) => void; close: () => void }) {
  let place: Place | null = null, night: Night | null = null, at = 0, made = 0, waiting = false, loaded = false
  const say = h('p', { class: 'note', role: 'status' }), out = h('div', { class: 'tonight-out' })
  const close = h('button', { type: 'button', class: 'icon close', 'aria-label': 'Close tonight’s sky', onclick: opt.close }, '✕')
  const makeForm = () => createPlaceForm('Show my sky', (p) => { place = p; say.textContent = ''; build() }, (t) => { say.textContent = t })
  const where = h('div')
  const canvas = h('canvas', { class: 'sky-map', role: 'img' }), mapTime = h('output', { class: 'on' })
  const slider = h('input', { type: 'range', min: '0', max: '1', value: '0', 'aria-label': 'Time tonight', oninput: () => { at = Number(slider.value); draw() } })
  root.append(h('header', {}, h('div', {}, h('p', { class: 'kind' }, 'From where you are'), h('h2', {}, 'Tonight’s sky')), close),
    h('div', { class: 'info-body' }, where, say, out, h('p', { class: 'note' }, 'South and west are minus numbers. Your location stays on this device.')))

  const row = (id: string, name: string, when: string, detail: string) =>
    h('button', { type: 'button', class: 'seen', onclick: () => opt.go(id) }, h('span', {}, name, h('span', { class: 'lit' }, detail)), h('span', { class: 'on' }, when))

  function passes(n: Night, p: Place): { list: [SpaceObject, Pass][]; loaded: boolean; old: boolean } {
    const earth = opt.registry.get('earth')!, sunAt = (t: Date) => scale(earth.position(t)!, -1)
    const found = BRIGHT.flatMap((id) => { const o = opt.registry.get(id); return o?.aroundEarth ? [o] : [] })
    let old = false
    const list = found.flatMap((o) => {
      const r = nextPasses(o.aroundEarth!, p, n.start, sunAt, 99, +n.end - +n.start)
      if (r.kind === 'nodata') old = true
      return r.kind === 'passes' ? r.passes.filter((x) => x.lit).map((x): [SpaceObject, Pass] => [o, x]) : []
    })
    return { list: list.sort((a, b) => +a[1].peak - +b[1].peak), loaded: found.length > 0, old }
  }
  function build() {
    if (!place) { out.replaceChildren(); return }
    const now = new Date()
    made = +now
    night = nightFor(place, now)
    if (!night) { out.replaceChildren(h('p', {}, 'It does not get dark there in the next day, so there is nothing to look for but the Moon and the Sun.')); return }
    const moon = moonTonight(place, night), planets = planetsTonight(place, night), sat = passes(night, place)
    waiting = !sat.loaded
    const steps = Math.floor((+night.end - +night.start) / STEP)
    // Open the map at an hour after dark, or now when it already is.
    at = +night.start - +now > 60000 ? Math.min(12, steps) : 0
    slider.max = String(steps); slider.value = String(at)
    const day = night.start.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    const whole = +night.end - +night.start > 86000000
    out.replaceChildren(
      h('p', { class: 'dark-times' }, whole ? `${day}. The Sun stays down, so it is dark all day.` : +night.start - +now < 60000 ? `Dark now, until ${clockTime(night.end)}.` : `${day}. Dark from ${clockTime(night.start)} to ${clockTime(night.end)}.`),
      h('div', { class: 'sky' }, canvas, h('div', { class: 'sky-time' }, slider, mapTime)),
      h('p', { class: 'note' }, 'This is the whole sky, with straight up in the middle. East is on the left because you are looking up: hold it over your head with north facing north.'),
      h('h3', {}, 'Moon'), row('moon', moon.name, `${moon.lit}% lit`, [moon.rise && `Rises ${clockTime(moon.rise)}`, moon.set && `sets ${clockTime(moon.set)}`].filter(Boolean).map((x, k) => (k ? x : cap(x as string))).join(', ') || (moon.seen ? 'Up all night' : 'Not up tonight')),
      h('h3', {}, 'Planets'), ...(planets.length ? planets.map((p) => row(p.id, p.name, `${clockTime(p.from)}–${clockTime(p.to)}`, `${p.eye}. Best at ${clockTime(p.best)}, in the ${p.direction}, ${Math.round(p.up)}° up`)) : [h('p', {}, 'None are well placed tonight.')]),
      h('h3', {}, 'Bright satellites'), ...(sat.list.length ? sat.list.map(([o, x]) => row(o.id, o.name, clockTime(x.peak), `${cap(x.from)} to ${x.to}, ${Math.round(x.maxUp)}° up`))
        : [h('p', {}, waiting ? (loaded ? 'Satellites could not be loaded.' : 'Loading satellites…') : sat.old ? 'The tracking data is too old to say.' : 'The stations and Hubble are not visible tonight.')]),
      h('p', { class: 'note' }, 'Times are on your device’s clock. Height is measured from the horizon: 90° is straight up, and a fist at arm’s length covers about 10°. Clouds are not included.'))
    draw()
  }
  function draw() {
    if (!night || !place) return
    const p = place, t = new Date(Math.min(+night.end, +night.start + at * STEP)), g = canvas.getContext('2d')!
    mapTime.textContent = clockTime(t)
    const S = 304, R = 132, C = S / 2, ratio = Math.min(devicePixelRatio || 1, 2)
    canvas.width = canvas.height = S * ratio
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.fillStyle = '#0a1330'; g.beginPath(); g.arc(C, C, R, 0, 7); g.fill()
    g.strokeStyle = 'rgba(160,180,220,.22)'; g.lineWidth = 1
    for (const r of [R, (R * 2) / 3, R / 3]) { g.beginPath(); g.arc(C, C, r, 0, 7); g.stroke() }
    const xy = (up: number, az: number) => { const r = ((90 - up) / 90) * R, a = (az * Math.PI) / 180; return [C - r * Math.sin(a), C - r * Math.cos(a)] as const }
    g.font = '11.5px system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#a3afc6'
    for (const [name, az] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) { const a = (az * Math.PI) / 180; g.fillText(name, C - (R + 11) * Math.sin(a), C - (R + 11) * Math.cos(a)) }
    const used: { x: number; y: number; w: number }[] = []
    const label = (name: string, x: number, y: number, color: string) => {
      const w = g.measureText(name).width, left = x + 8 + w > C + Math.sqrt(Math.max(0, R * R - (y - C) ** 2)) + 6, x0 = left ? x - 8 - w : x + 8
      if (used.some((u) => Math.abs(u.y - y) < 13 && x0 < u.x + u.w && u.x < x0 + w)) return
      used.push({ x: x0, y, w }); g.textAlign = 'left'; g.fillStyle = color; g.fillText(name, x0, y)
    }
    const seen: string[] = []
    for (const [id, name, body] of [...SKY_BODIES].sort((a, b) => Number(['uranus', 'neptune'].includes(a[0])) - Number(['uranus', 'neptune'].includes(b[0])))) {
      const l = lookAt(body, p, t)
      if (l.up < 0) continue
      const [x, y] = xy(l.up, l.az), faint = id === 'uranus' || id === 'neptune'
      g.fillStyle = id === 'moon' ? '#f4f1e6' : opt.registry.get(id)?.color ?? '#ffd'
      g.beginPath(); g.arc(x, y, id === 'moon' ? 6.5 : faint ? 2 : 4, 0, 7); g.fill()
      label(name, x, y, id === 'moon' ? '#fff' : faint ? '#a3afc6' : '#ffcf7a')
      if (!faint) seen.push(`${name} in the ${compass(l.az)}, ${Math.round(l.up)}° up`)
    }
    for (const o of stars()) {
      const l = lookFrom(p, o.position(t)!, t)
      if (l.up < 0) continue
      const [x, y] = xy(l.up, l.az), m = o.magnitude!
      g.fillStyle = `rgba(255,255,255,${Math.min(1, 0.95 - m * 0.13)})`
      g.beginPath(); g.arc(x, y, Math.max(0.6, 2.3 - m * 0.42), 0, 7); g.fill()
      if (m < 0.6) label(o.name, x, y, 'rgba(200,212,235,.8)')
    }
    canvas.setAttribute('aria-label', `Map of the sky at ${clockTime(t)}. ${seen.join('; ') || 'No planets are up'}.`)
  }
  let starList: SpaceObject[] = []
  const stars = () => (starList.length ? starList : (starList = [...opt.registry.all()].filter((o) => o.kind === 'star' && o.id !== 'sun' && o.magnitude !== undefined && o.magnitude < 3.8).sort((a, b) => a.magnitude! - b.magnitude!)))
  return {
    open() { root.hidden = false; say.textContent = ''; place = savedPlace(); where.replaceChildren(makeForm()); build(); (place ? close : where.querySelector('input'))?.focus() },
    hide() { root.hidden = true; where.replaceChildren() },
    get shown() { return !root.hidden },
    tick() { if (root.hidden || !place) return; if ((waiting && BRIGHT.some((id) => opt.registry.get(id))) || (night && Date.now() > +night.end) || (!night && Date.now() - made > 600000)) build() },
    /** Stars and satellites arrive after the page opens. */
    refresh(all: boolean) { loaded = all; if (!root.hidden) build() },
  }
}

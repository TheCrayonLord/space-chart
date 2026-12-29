import type { Place } from '../core/passes'
import { h } from './dom'

const PLACE = 'space-chart-place'
const valid = (p: Place) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180
export function savedPlace(): Place | null {
  try { const p = JSON.parse(localStorage.getItem(PLACE) ?? 'null'); return p && valid(p) ? p : null } catch { return null }
}
/** Asks where on Earth you are, and remembers it on this device only. */
export function createPlaceForm(button: string, use: (p: Place) => void, say: (text: string) => void) {
  const place = savedPlace()
  const field = (max: number, value?: number) => h('input', { type: 'number', step: 'any', min: String(-max), max: String(max), value: value === undefined ? '' : String(value), required: true })
  const lat = field(90, place?.lat), lon = field(180, place?.lon)
  const save = (p: Place) => { try { localStorage.setItem(PLACE, JSON.stringify(p)) } catch { /* private browsing: fine without it */ } use(p) }
  const find = () => {
    const no = () => say('Your device did not share a location. You can type your latitude and longitude instead.')
    if (!navigator.geolocation) { no(); return }
    say('Finding your location…')
    navigator.geolocation.getCurrentPosition((g) => {
      const p = { lat: Number(g.coords.latitude.toFixed(2)), lon: Number(g.coords.longitude.toFixed(2)) }
      lat.value = String(p.lat); lon.value = String(p.lon); save(p)
    }, no, { timeout: 10000, maximumAge: 600000 })
  }
  return h('form', { class: 'place', onsubmit: (e: Event) => {
    e.preventDefault()
    const p = { lat: Number(lat.value), lon: Number(lon.value) }
    if (valid(p)) save(p)
  } }, h('div', { class: 'pair' }, h('label', {}, 'Latitude', lat), h('label', {}, 'Longitude', lon)), h('div', { class: 'pair' }, h('button', { type: 'submit', class: 'quiet' }, button), h('button', { type: 'button', class: 'quiet', onclick: find }, 'Use my location')))
}

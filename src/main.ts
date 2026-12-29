import './style.css'
import { galaxyObjects, beyondObjects, type BeyondEntry } from './catalog/galaxies'
import { minorMoonObjects } from './catalog/moons'
import { addMissions, type MissionData } from './catalog/missions'
import { SAT_TYPES, type SatType } from './catalog/satellite-groups'
import { solarDataObjects } from './catalog/probes'
import { Registry } from './catalog/registry'
import { loadSatellites, satelliteId, satelliteObjects } from './catalog/satellites'
import { smallBodyObjects } from './catalog/smallbodies'
import { coreSolarObjects } from './catalog/solar'
import { exoplanetObjects, starObjects } from './catalog/stars'
import { Clock } from './core/clock'
import { norm, sub } from './core/frames'
import { jdToDate } from './core/kepler'
import type { SpaceObject } from './core/types'
import { AU_KM, LY_KM, formatDistance, formatLightTime } from './core/units'
import { MILKY_NORTH, milkyWayCloud, spiralCloud, spiralNorth } from './render/milkyway'
import { Cloud } from './render/points'
import { SpaceScene } from './render/scene'
import { fillCredits } from './ui/credits'
import { createInfoTab } from './ui/infotab'
import { createJumpList } from './ui/jumplist'
import { createLayers } from './ui/layers'
import { createScaleBar } from './ui/scalebar'
import { LIVELY } from './core/clock'
import { createTimeBar } from './ui/timebar'
import { h } from './ui/dom'
import { createReplay, overviewKm } from './ui/replay'
import { createSatTypes } from './ui/sattypes'
import { createTonight } from './ui/tonight'
import type { Moment } from './content/journeys'
import { createTour } from './ui/tour'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
async function getJson<T>(name: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`)
  if (!r.ok) throw new Error(`${name} data could not be loaded (${r.status})`)
  return r.json() as Promise<T>
}

const registry = new Registry(), clock = new Clock()
registry.add(coreSolarObjects())
let stories: typeof import('./content/stories') | null = null

function noGraphics() {
  document.body.innerHTML = '<p style="padding:2rem;max-width:32rem">Space Chart needs 3D graphics (WebGL), which this browser has turned off or does not support. Try a current version of Chrome, Safari, Firefox or Edge.</p>'
}
let scene: SpaceScene
try { scene = new SpaceScene($<HTMLCanvasElement>('space'), $<HTMLCanvasElement>('overlay'), registry, clock) } catch (e) { noGraphics(); throw e }

const calm = matchMedia('(prefers-reduced-motion: reduce)')
if (!calm.matches) clock.setRate(LIVELY)
const phone = matchMedia('(max-width: 760px)')
let returnTo: HTMLElement | null = null

const info = createInfoTab($('info'), { registry, now: () => clock.now(), story: (id) => stories?.getStory(id), go, setDate: (d, slow) => { clock.setDate(d); if (slow) clock.setRate(1); drawTime() }, measure: startRuler, look, closeUp: (id) => { scene.goTo(id, calm.matches, scene.closeKm(id)); if (Math.abs(clock.rate) > 1) { clock.setRate(1); drawTime() } }, replay: (o) => replay.start(o), canGo: (id) => scene.canGo(id), isHere: (id) => scene.headingFor === id, close: () => select(null) })
const jump = createJumpList($<HTMLInputElement>('search'), $('results'), $('groups'), { registry, go })
createLayers($('layers'), scene.layers)
let satellites: { cloud: Cloud; types: SatType[] } | null = null
const filterSatellites = () => satellites?.cloud.filter((k) => !scene.hiddenTypes.has(satellites!.types[k]))
const countSatellites = createSatTypes($('sat-types'), {
  hidden: scene.hiddenTypes, changed: filterSatellites,
  only: (id) => {
    tour.stop(); replay.stop(true); select(null); openPanel(false)
    if (!scene.layers.satellites) $('layers').querySelector('input')!.click()
    if (Math.abs(clock.rate) >= 3600) { clock.setRate(LIVELY); drawTime() }
    scene.goTo('earth', calm.matches, SAT_TYPES.find((t) => t.id === id)!.viewKm * scene.room)
  },
})
const drawTime = createTimeBar($('time'), clock)
const drawScale = createScaleBar($('scale'))
fillCredits($<HTMLDialogElement>('credits'))
$('about').addEventListener('click', () => $<HTMLDialogElement>('credits').showModal())

function layout() {
  const open = !!info.current || tonight.shown
  document.body.classList.toggle('has-info', open)
  const small = phone.matches
  scene.inset = { left: small ? 0 : 280, right: !small && open ? 354 : 0, bottom: replay.running ? (small ? 250 : 130) : small && open ? window.innerHeight * 0.48 : 0 }
}
function openPanel(open: boolean) {
  document.body.classList.toggle('panel-open', open)
  $('menu').setAttribute('aria-expanded', String(open))
  $('menu').textContent = open ? 'Close' : 'Go to…'
}
$('menu').addEventListener('click', () => openPanel(!document.body.classList.contains('panel-open')))

function startRuler(id: string) {
  scene.ruler = { from: id, to: null }
  if (phone.matches) select(null)
  drawRuler()
}
function drawRuler() {
  const r = scene.ruler, box = $('ruler')
  box.hidden = !r
  if (!r) return
  const from = registry.get(r.from)!, to = r.to ? registry.get(r.to) : undefined
  const t = clock.now(), a = from.position(t), b = to?.position(t)
  const text = !to ? `Measuring from ${from.name}. Now choose anything else.`
    : a && b ? `${from.name} to ${to.name}: ${formatDistance(norm(sub(a, b)))}. Light takes ${formatLightTime(norm(sub(a, b))).replace('light-', '')}.` : 'No position data for this date.'
  if (box.firstChild?.textContent !== text) box.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'quiet', onclick: () => { scene.ruler = null; drawRuler() } }, to ? 'Clear' : 'Cancel'))
}
function select(id: string | null) {
  const o = id ? registry.get(id) ?? null : null
  if (o && scene.ruler && !scene.ruler.to && scene.ruler.from !== o.id) { scene.ruler.to = o.id; drawRuler() }
  if (o && !info.current) returnTo = document.activeElement as HTMLElement
  if (o) tonight.hide()
  scene.selectedId = o?.id ?? null
  info.show(o, !!o && document.activeElement !== $('search') && document.activeElement !== document.body)
  if (!o && returnTo?.isConnected) { returnTo.focus(); returnTo = null }
  layout()
}
function go(id: string) {
  if (!registry.get(id)) return
  tour.stop()
  replay.stop(true)
  openPanel(false)
  scene.goTo(id, calm.matches)
  select(id)
  const address = `#${encodeURIComponent(id)}`
  if (location.hash !== address) history.pushState(null, '', address)
}
const tour = createTour($('tour'), {
  registry, now: () => clock.now(), auto: () => !calm.matches, read: go,
  fly: (id) => { select(null); scene.selectedId = id; scene.goTo(id, calm.matches) },
})
const replay = createReplay($('replay'), {
  scene, clock, look, changed: () => layout(), calm: () => calm.matches, room: () => scene.room,
  begun: () => { tour.stop(); openPanel(false); select(null); scene.ruler = null; drawRuler() },
  ended: (id) => { drawTime(); go(id) },
})
/** Shows where a spacecraft was at one moment of its trip. */
function look(o: SpaceObject, m: Moment) {
  clock.setDate(m.date)
  clock.setRate(calm.matches ? 1 : LIVELY)
  if (clock.paused) clock.resume()
  drawTime()
  const stop = o.journey?.near.find((n) => n.body === m.body && Math.abs(+jdToDate(n.at) - +m.date) < 86400000)
  if (stop) scene.goTo(stop.body, calm.matches, Math.max(registry.get(stop.body)!.radiusKm! * 4.6, stop.km * 3.4) * scene.room)
  else scene.goTo('sun', calm.matches, overviewKm(o, m.date) * scene.room, 0.95)
  if (info.current !== o) select(o.id)
}
const tonight = createTonight($('tonight'), { registry, go, close: () => { tonight.hide(); layout(); if (phone.matches) $('menu').focus(); else $('open-tonight').focus() } })
$('open-tonight').addEventListener('click', () => { tour.stop(); replay.stop(true); drawTime(); select(null); openPanel(false); tonight.open(); layout() })
$('start-tour').addEventListener('click', () => { replay.stop(true); tonight.hide(); layout(); openPanel(false); scene.ruler = null; drawRuler(); clock.reset(); clock.setRate(calm.matches ? 1 : LIVELY); tour.start() })
scene.onClick = (id) => { if (replay.running) return; if (tour.running) tour.hold(); select(id) }
scene.onOpen = go

/** An address like #jupiter opens there. Data arrives in stages, so keep trying until it is all in. */
let wanted: string | null = null
try { wanted = decodeURIComponent(location.hash.slice(1)) || null } catch { /* a broken address opens the usual view */ }
function tryWanted(last = false) {
  if (!wanted) return
  if (registry.get(wanted)) { const id = wanted; wanted = null; go(id) } else if (last) { wanted = null; go('sun') }
}
addEventListener('hashchange', () => { try { wanted = decodeURIComponent(location.hash.slice(1)) || null } catch { wanted = null } tryWanted(true) })

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && tour.running) { tour.stop(); scene.selectedId = null; return }
  if (e.key === 'Escape' && replay.running) { replay.stop(); return }
  if (e.key === 'Escape' && document.body.classList.contains('panel-open')) { openPanel(false); $('menu').focus(); return }
  if (e.key === 'Escape' && scene.ruler && !$<HTMLDialogElement>('credits').open) { scene.ruler = null; drawRuler(); return }
  if (e.key === 'Escape' && info.current && !$<HTMLDialogElement>('credits').open) { select(null); return }
  if (e.key === 'Escape' && tonight.shown && !$<HTMLDialogElement>('credits').open) { tonight.hide(); layout(); $('open-tonight').focus(); return }
  if ((e.target as HTMLElement).closest('input, nav, aside, dialog')) { return }
  const k: Record<string, () => void> = {
    ArrowLeft: () => scene.turn(-0.08, 0), ArrowRight: () => scene.turn(0.08, 0), ArrowUp: () => scene.turn(0, 0.08), ArrowDown: () => scene.turn(0, -0.08),
    '+': () => scene.zoomBy(0.8), '=': () => scene.zoomBy(0.8), '-': () => scene.zoomBy(1.25), '/': () => { if (phone.matches) openPanel(true); $('search').focus() },
  }
  if (k[e.key] && !e.metaKey && !e.ctrlKey) { e.preventDefault(); k[e.key]() }
})
addEventListener('resize', () => { scene.resize(); layout() })
phone.addEventListener('change', () => { openPanel(false); layout() })

const notices = new Map<string, string>()
function notice(key: string, text: string | null) {
  if (text) notices.set(key, text)
  else notices.delete(key)
  const say = [...notices.values()][0] ?? ''
  if ($('notice').textContent !== say) $('notice').textContent = say
  $('notice').hidden = !say
}

const ZERO = () => [0, 0, 0] as [number, number, number]
const nearList = () => { scene.near = [...registry.all()].filter((o) => o.importance > 0.5 && !['star', 'galaxy', 'extragalactic', 'exoplanet'].includes(o.kind)) }

async function addSatellites() {
  // Only slow when our saved copy is old and fresh data has to come from CelesTrak.
  const slow = window.setTimeout(() => notice('fetching', 'Fetching fresh satellite positions…'), 2500)
  const set = await loadSatellites(new Date()).finally(() => { clearTimeout(slow); notice('fetching', null) })
  const objects = satelliteObjects(set.records, set.epoch.toISOString().slice(0, 10), set.groups)
  registry.add(objects)
  nearList()
  const ids = set.records.map((r) => satelliteId(r.NORAD_CAT_ID))
  const cloud = new Cloud(ids, 1, new Float32Array(ids.length * 3), objects.map((o) => o.color!), ids.map(() => 1.7), false)
  satellites = { cloud, types: objects.map((o) => o.satType!) }
  countSatellites(objects.reduce((n, o) => n.set(o.satType!, (n.get(o.satType!) ?? 0) + 1), new Map<SatType, number>()))
  filterSatellites()
  const worker = new Worker(new URL('./catalog/satellite.worker.ts', import.meta.url), { type: 'module' })
  type Snapshot = { t: number; positions: Float32Array }
  let a = null as Snapshot | null, b = null as Snapshot | null, asked = 0, busy = false
  worker.onmessage = (e: MessageEvent<Snapshot>) => { busy = false; a = b; b = e.data }
  worker.onerror = () => { busy = true; notice('worker', 'Satellites could not be started in this browser.') }
  worker.postMessage({ records: set.records })
  const day = set.epoch.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const earth = registry.get('earth')!
  scene.addCloud({
    cloud, layer: 'satellites', origin: (t) => earth.position(t),
    fade: (v, _s, c) => {
      const near = norm(sub(v.focus, earth.position(c.now())!)) + v.distanceKm
      const tooFar = Math.abs(+c.now() - +set.epoch) > 7 * 86400000, tooFast = Math.abs(c.rate) >= 3600 && !c.paused
      const around = near < 3e6 && scene.layers.satellites
      notice('satellites', !around ? null : tooFar ? `Satellites are hidden: tracking data only covers about a week either side of ${day}.` : tooFast ? 'Satellites are hidden at this speed: they circle Earth too fast to follow.' : null)
      return tooFar || tooFast ? 0 : 0.62 * clamp01((3e6 - near) / 2e6)
    },
    update: (t, visible) => {
      if (!visible) return
      const now = +t, rate = clock.paused ? 0 : clock.rate
      const lead = rate * 1000
      const stale = !b || (rate >= 0 ? now >= b.t - Math.abs(lead) * 0.1 : now <= b.t + Math.abs(lead) * 0.1) || Math.abs(now - b.t) > Math.abs(lead) * 3 + 5000
      if (stale && !busy && asked !== now + lead) { busy = true; asked = now + lead; worker.postMessage({ t: asked }) }
      if (!b) return
      const from = a ?? b, span = b.t - from.t
      const w = span ? clamp01((now - from.t) / span) : 1
      const out = cloud.local
      for (let k = 0; k < out.length; k++) { const q = from.positions[k] + (b.positions[k] - from.positions[k]) * w; out[k] = q === q ? q : 0 }
      if (cloud.hiddenIndex >= 0) out.fill(0, cloud.hiddenIndex * 3, cloud.hiddenIndex * 3 + 3)
      cloud.touch()
    },
  })
}

function fixedCloud(objects: SpaceObject[], unitKm: number, size: (o: SpaceObject) => number, layer: 'stars' | 'galaxies', fade: (sunKm: number) => number) {
  const local = new Float32Array(objects.length * 3), t = clock.now()
  objects.forEach((o, k) => { const p = o.position(t)!; local.set([p[0] / unitKm, p[1] / unitKm, p[2] / unitKm], k * 3) })
  scene.addCloud({ cloud: new Cloud(objects.map((o) => o.id), unitKm, local, objects.map((o) => o.color ?? '#fff'), objects.map(size)), layer, origin: ZERO, fade: (_v, sunKm) => fade(sunKm) })
}

async function addStars() {
  const [stars, exo] = await Promise.all([getJson<Parameters<typeof starObjects>[0]>('stars'), getJson<Parameters<typeof starObjects>[1]>('exoplanets')])
  const objects = starObjects(stars, exo)
  registry.add(objects)
  registry.add(exoplanetObjects(exo, registry))
  scene.namedStars = objects.filter((o) => o.importance > 0.3)
  // Bright stars as seen from here look bigger, so the real constellations appear in the sky.
  fixedCloud(objects, LY_KM, (o) => (o.magnitude === undefined ? 0.7 : Math.max(0.75, 4.6 - 0.62 * o.magnitude)), 'stars', (s) => clamp01((6e4 * LY_KM - s) / (5e4 * LY_KM)))
}
async function addSmallBodies() {
  const objects = smallBodyObjects(await getJson('smallbodies'))
  registry.add(objects)
  const local = new Float32Array(objects.length * 3)
  const cloud = new Cloud(objects.map((o) => o.id), AU_KM, local, objects.map((o) => o.color ?? '#b8a68c'), objects.map((o) => (o.importance > 0.4 ? 2.4 : 1.5)))
  let made = NaN, turn = 0
  scene.addCloud({
    cloud, layer: 'asteroids', origin: ZERO,
    fade: (v, s) => 0.7 * clamp01((v.distanceKm / AU_KM - 0.15) / 1.5) * clamp01((3000 * AU_KM - s) / (2000 * AU_KM)),
    update: (t, visible) => {
      if (!visible || (Math.abs(+t - made) < 3600000 && turn === 0)) return
      if (turn === 0) made = +t
      // A quarter of them each frame keeps things smooth.
      const at = new Date(made), n = objects.length, q = Math.ceil(n / 4)
      for (let k = turn * q; k < Math.min(n, (turn + 1) * q); k++) { const p = objects[k].position(at)!; local.set([p[0] / AU_KM, p[1] / AU_KM, p[2] / AU_KM], k * 3) }
      turn = (turn + 1) % 4
      cloud.touch()
    },
  })
}
async function addStories() {
  stories = await import('./content/stories')
  const far = beyondObjects(stories.beyondEntries as Record<string, BeyondEntry>)
  registry.add(far)
  scene.farObjects = far
  scene.facing.set('milky-way', MILKY_NORTH)
  addSpirals(far)
  const centre = registry.get('milky-way')!.position(clock.now())!
  scene.addCloud({ cloud: milkyWayCloud(centre), layer: 'galaxies', origin: () => centre, pickable: false, fade: (_v, s) => 0.42 * clamp01((s / LY_KM - 1000) / 15000) * clamp01((3e8 * LY_KM - s) / (2e8 * LY_KM)) })
}
/** Tilts are invented, except that the Sombrero is known to be nearly edge-on. */
const SPIRALS: Record<string, number> = { m31: 1.2, m33: 0.9, m51: 0.35, m81: 1, m101: 0.3, m104: 1.45 }
function addSpirals(far: SpaceObject[]) {
  far.forEach((o, k) => {
    if (!(o.id in SPIRALS) || !o.spanKm) return
    const at = o.position(clock.now())!, north = spiralNorth(at, SPIRALS[o.id]), span = o.spanKm
    scene.facing.set(o.id, north)
    o.accuracyNote = [o.accuracyNote, 'The spiral drawn here is an illustration.'].filter(Boolean).join(' ')
    scene.addCloud({
      cloud: spiralCloud(o.id, span / LY_KM, north, [1, 0.2, 0.1], 9000, k + 11), layer: 'galaxies', origin: () => at, pickable: false,
      fade: (v) => { const px = (span / Math.max(v.distanceKm, norm(sub(v.focus, at)))) * scene.focalPx; return 0.6 * clamp01((px - 25) / 80) },
    })
  })
}
async function addGalaxies() {
  const objects = galaxyObjects(await getJson('galaxies'))
  registry.add(objects)
  fixedCloud(objects, 1e6 * LY_KM, (o) => (o.importance > 0.3 ? 2.6 : 1.7), 'galaxies', (s) => 0.8 * clamp01((s / LY_KM - 3e5) / 3e6))
}

let lastUi = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  replay.tick()
  scene.render()
  drawScale(scene.kmPerPixel)
  if (now - lastUi > 400) { lastUi = now; drawTime(); info.tick(); tonight.tick(); drawRuler() }
}

async function start() {
  layout()
  jump.build()
  scene.goTo('earth', true, 62000)
  requestAnimationFrame(frame)
  await getJson<Parameters<typeof solarDataObjects>[0]>('solar').then((d) => registry.add(solarDataObjects(d, registry)))
    .catch((e) => { console.error(e); notice('solar', 'Moons and spacecraft could not be loaded. Check your connection and reload.') })
  nearList()
  jump.refresh()
  tryWanted()
  const parts: [string, Promise<void>][] = [
    ['spacecraft journeys', getJson<MissionData>('missions').then((d) => addMissions(d, (id) => registry.get(id)))], ['stories', addStories()], ['moons', getJson<Parameters<typeof minorMoonObjects>[0]>('moons').then((d) => registry.add(minorMoonObjects(d, registry)))],
    ['asteroids', addSmallBodies()], ['stars', addStars()], ['galaxies', addGalaxies()],
  ]
  const failed: string[] = []
  const watch = ([name, p]: [string, Promise<void>]) => p.then(() => { tryWanted() }, (e) => { console.error(e); failed.push(name) })
  const craft = watch(['satellites', addSatellites()])
  await Promise.all(parts.map(watch))
  if (stories) registry.add(stories.exomoonObjects(registry))
  jump.refresh()
  tryWanted()
  if (info.current) info.show(info.current)
  tonight.refresh(false)
  await craft
  if (failed.length) notice('failed', `Some things could not be loaded: ${failed.join(', ')}. Reload to try again.`)
  jump.refresh()
  tryWanted(true)
  tonight.refresh(true)
  document.body.dataset.ready = 'true'
}
void start()

declare global { interface Window { spaceChart: { scene: SpaceScene; registry: Registry; clock: Clock; go: typeof go } } }
window.spaceChart = { scene, registry, clock, go }

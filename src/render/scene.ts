import * as THREE from 'three'
import type { Registry } from '../catalog/registry'
import { flight, kmPerPixel, toRender, zoom, type View } from '../core/camera'
import type { Clock } from '../core/clock'
import { norm, sub } from '../core/frames'
import type { SatType } from '../catalog/satellite-groups'
import type { SpaceObject, Vec3 } from '../core/types'
import { AU_KM, LY_KM } from '../core/units'
import { BodyMesh, glowTexture } from './bodies'
import { CRAFT, craftKm, CraftMesh } from './craft'
import { JourneyLines } from './journey'
import { pick, placeLabels, type PickItem } from './labels'
import { OrbitLine } from './orbits'
import type { Cloud } from './points'
import { clipSegment } from './ruler'

const FOV = 50
const TAN = Math.tan((FOV * Math.PI) / 360)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

export interface Layers { satellites: boolean; orbits: boolean; labels: boolean; stars: boolean; asteroids: boolean; galaxies: boolean }
export interface CloudEntry {
  cloud: Cloud
  layer: keyof Layers | null
  origin(t: Date): Vec3 | null
  /** How strongly to draw it, from 0 to 1. */
  fade(v: View, sunKm: number, clock: Clock): number
  update?(t: Date, visible: boolean): void
  pickable?: boolean
}
interface Shown { o: SpaceObject; at: Vec3; x: number; y: number; depth: number; radiusPx: number }

export class SpaceScene {
  view: View = { focus: [0, 0, 0], distanceKm: 40 * AU_KM, yaw: -1.2, pitch: 0.5 }
  focusId = 'sun'
  selectedId: string | null = null
  layers: Layers = { satellites: true, orbits: true, labels: true, stars: true, asteroids: true, galaxies: true }
  onClick: (id: string | null) => void = () => {}
  onOpen: (id: string) => void = () => {}
  /** Direction each drawn galaxy faces, so we arrive looking at its disc. */
  facing = new Map<string, Vec3>()
  ruler: { from: string; to: string | null } | null = null
  /** Kinds of satellite that are switched off. */
  hiddenTypes = new Set<SatType>()
  /** A spacecraft whose route is always drawn, even with orbit lines off. */
  pathId: string | null = null
  /** Screen space covered by panels, so the focus stays centred in what is left. */
  inset = { left: 0, right: 0, bottom: 0 }

  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 1e-4, 1e25)
  private overlay: HTMLCanvasElement
  private pen: CanvasRenderingContext2D
  private light = new THREE.PointLight('#ffffff', 3.4, 0, 0)
  private bodies = new Map<string, BodyMesh>()
  private orbits = new Map<string, OrbitLine>()
  private crafts = new Map<string, CraftMesh>()
  private journeys = new Map<string, JourneyLines>()
  private glows = new Map<string, THREE.Sprite>()
  private glowMap = glowTexture()
  private clouds: CloudEntry[] = []
  private shown: Shown[] = []
  private trip: { path: (s: number) => View; from: View; fromId: string; toId: string; start: number; ms: number; to: View } | null = null
  private w = 1
  private h = 1
  private widths = new Map<string, number>()
  private registry: Registry
  private clock: Clock
  frames = 0

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, registry: Registry, clock: Clock) {
    this.registry = registry; this.clock = clock; this.overlay = overlay
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor('#05070d')
    this.pen = overlay.getContext('2d')!
    this.camera.up.set(0, 0, 1)
    this.scene.add(this.light, new THREE.AmbientLight('#aab4cc', 0.09))
    this.resize()
    this.listen(overlay)
  }

  resize() {
    this.w = window.innerWidth; this.h = window.innerHeight
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(this.w, this.h, false)
    this.overlay.width = this.w * ratio; this.overlay.height = this.h * ratio
    this.pen.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.camera.aspect = this.w / this.h
  }
  addCloud(c: CloudEntry) { this.clouds.push(c); this.scene.add(c.cloud.points) }

  get focalPx() { return this.h / 2 / TAN }
  get kmPerPixel() { return kmPerPixel(this.view, FOV, this.h) }
  get headingFor() { return this.trip?.toId ?? this.focusId }
  get flying() { return this.trip !== null }

  private minKm(o: SpaceObject | undefined) { return o && craftKm(o.id) ? craftKm(o.id) * 0.6 : o?.radiusKm ? o.radiusKm * 1.2 : (o?.viewKm ?? 100) * 0.02 }
  /** How much farther back to stand on a narrow screen. */
  get room() { return Math.max(1, 0.8 / this.camera.aspect) }
  closeKm(id: string) { return craftKm(id) * 2.1 * this.room }
  private framing(o: SpaceObject, t: Date): View {
    const p = o.position(t) ?? this.view.focus
    // On a narrow phone the width is what limits us.
    const room = this.room
    const distanceKm = Math.min((o.radiusKm && o.kind !== 'star' ? o.radiusKm * 4.6 : o.radiusKm ? o.radiusKm * 7 : (o.viewKm ?? 1000) * 3.4) * room, 1e24)
    // Arrive on the sunlit side.
    const star = this.systemStar(o)?.position(t) ?? [0, 0, 0]
    const d = sub(star, p)
    const lit = norm(d) > 0 && o.kind !== 'star' && norm(d) < 1e4 * AU_KM
    const face = this.facing.get(o.id)
    if (face) return { focus: p, distanceKm, yaw: Math.atan2(face[1], face[0]) + 0.35, pitch: Math.max(-1.3, Math.min(1.3, Math.asin(face[2]) + (face[2] > 0.6 ? -0.4 : 0.4))) }
    if (o.kind === 'satellite' || o.kind === 'station') {
      // Look at it from above and to the side, with Earth's curve behind.
      const e = sub(p, this.registry.get('earth')!.position(t)!), n = norm(e), flat = Math.hypot(e[0], e[1]) || 1
      const side = [-e[1] / flat, e[0] / flat, 0]
      const [c, q] = [Math.cos(1.12), Math.sin(1.12)]
      const at = [0, 1, 2].map((k) => (e[k] / n) * c + side[k] * q)
      return { focus: p, distanceKm, yaw: Math.atan2(at[1], at[0]), pitch: Math.max(-1.3, Math.min(1.3, Math.asin(at[2]))) }
    }
    return { focus: p, distanceKm, yaw: lit ? Math.atan2(d[1], d[0]) + 0.65 : this.view.yaw, pitch: 0.32 }
  }
  private systemStar(o: SpaceObject | undefined): SpaceObject | undefined {
    let x = o
    while (x && x.kind !== 'star') x = x.parentId ? this.registry.get(x.parentId) : undefined
    return x
  }
  private systemRoot(o: SpaceObject | undefined): SpaceObject | undefined {
    let x = o
    while (x?.parentId) {
      const p = this.registry.get(x.parentId)
      if (!p || p.kind === 'star') break
      x = p
    }
    return x
  }

  canGo(id: string) { return !!this.registry.get(id)?.position(this.clock.now()) }
  /** Ids of the spacecraft drawn as solid shapes right now. */
  get drawnCraft() { return [...this.crafts].filter(([, c]) => c.group.visible).map(([id]) => id) }
  get drawnRoutes() { return [...this.journeys.keys()] }
  get drawnBodies() { return this.bodies.size }
  goTo(id: string, instant = false, distanceKm?: number, pitch?: number) {
    const o = this.registry.get(id)
    const t = this.clock.now()
    if (!o || !o.position(t)) return
    const to = this.framing(o, t)
    if (distanceKm) to.distanceKm = distanceKm
    if (pitch) to.pitch = pitch
    if (distanceKm && distanceKm < craftKm(id) * 9) to.yaw += CRAFT[id].turn ?? 0
    if (instant) { this.view = to; this.focusId = id; this.trip = null; return }
    const gap = norm(sub(to.focus, this.view.focus))
    const span = Math.abs(Math.log10(Math.max(gap, to.distanceKm, this.view.distanceKm) / Math.min(to.distanceKm, this.view.distanceKm)))
    this.trip = { path: flight(this.view, to), from: this.view, fromId: this.focusId, toId: id, start: performance.now(), ms: Math.min(4000, 1500 + span * 260), to }
  }

  private listen(el: HTMLElement) {
    const pts = new Map<number, { x: number; y: number }>()
    let moved = 0, spread = 0, last = { at: 0, x: 0, y: 0, id: null as string | null }
    const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size === 1) moved = 0
      if (pts.size === 2) { spread = gap(); moved = 99 }
    })
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId)
      if (!p) { el.style.cursor = e.pointerType === 'mouse' && this.pickAt(e.clientX, e.clientY, 12) ? 'pointer' : ''; return }
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      p.x = e.clientX; p.y = e.clientY
      moved += Math.abs(dx) + Math.abs(dy)
      if (pts.size === 1 && moved > 4) this.turn(-dx * 0.0055, dy * 0.0055)
      else if (pts.size === 2) { const g = gap(); if (spread > 0 && g > 0) this.zoomBy(spread / g); spread = g }
    })
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId) || e.type === 'pointercancel' || moved > 6 || pts.size) return
      const now = performance.now()
      // Opening the tab shifts the picture, so a second click means whatever the first one hit.
      if (last.id && now - last.at < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 20) { this.onOpen(last.id); last.id = null; return }
      const id = this.pickAt(e.clientX, e.clientY, e.pointerType === 'mouse' ? 12 : 24)
      last = { at: now, x: e.clientX, y: e.clientY, id }
      this.onClick(id)
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', (e) => {
      e.preventDefault()
      const px = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY
      this.zoomBy(Math.exp(Math.max(-150, Math.min(150, px)) * 0.0022))
    }, { passive: false })
  }
  turn(yaw: number, pitch: number) {
    if (this.trip) return
    this.view = { ...this.view, yaw: this.view.yaw + yaw, pitch: Math.min(1.55, Math.max(-1.55, this.view.pitch + pitch)) }
  }
  zoomBy(factor: number) {
    // During a flight, zooming changes how close we end up.
    if (this.trip) { this.trip.to = zoom(this.trip.to, factor, this.minKm(this.registry.get(this.trip.toId))); return }
    this.view = zoom(this.view, factor, this.minKm(this.registry.get(this.focusId)))
  }

  private basis!: { f: Vec3; r: Vec3; u: Vec3; cx: number; cy: number }
  private aim() {
    const { yaw, pitch } = this.view
    const f: Vec3 = [-Math.cos(pitch) * Math.cos(yaw), -Math.cos(pitch) * Math.sin(yaw), -Math.sin(pitch)]
    const r: Vec3 = [-Math.sin(yaw), Math.cos(yaw), 0]
    const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
    const cx = (this.inset.left + this.w - this.inset.right) / 2, cy = (this.h - this.inset.bottom) / 2
    this.basis = { f, r, u, cx, cy }
    this.camera.setViewOffset(this.w, this.h, this.w / 2 - cx, this.h / 2 - cy, this.w, this.h)
    this.camera.position.set(0, 0, 0)
    this.camera.lookAt(f[0], f[1], f[2])
    this.camera.updateMatrixWorld()
  }
  private project(p: Vec3): { x: number; y: number; depth: number } {
    const { f, r, u, cx, cy } = this.basis
    const z = p[0] * f[0] + p[1] * f[1] + p[2] * f[2]
    const k = z > 0 ? this.focalPx / z : NaN
    return { x: cx + (p[0] * r[0] + p[1] * r[1] + p[2] * r[2]) * k, y: cy - (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) * k, depth: z }
  }
  /** Where an object is on screen, or null when it is out of sight. */
  screenPosition(id: string) {
    const s = this.shown.find((q) => q.o.id === id)
    return s ? { x: s.x, y: s.y, radiusPx: s.radiusPx } : null
  }

  private candidates(sunKm: number): SpaceObject[] {
    const set = new Set<SpaceObject>()
    const add = (o?: SpaceObject) => { if (o) set.add(o) }
    add(this.registry.get('sun'))
    if (sunKm < 0.3 * LY_KM) for (const o of this.near) set.add(o)
    for (const id of [this.focusId, this.trip?.toId, this.selectedId]) {
      const o = id ? this.registry.get(id) : undefined
      if (!o) continue
      add(o)
      const root = this.systemRoot(o)
      add(root)
      const star = this.systemStar(o)
      if (star && star.id !== 'sun') { add(star); for (const c of this.registry.children(star.id)) { add(c); this.registry.children(c.id).forEach(add) } }
      if (root && root.id !== 'sun' && root.id !== 'earth') this.registry.children(root.id).forEach(add)
    }
    if (this.layers.stars && sunKm > 0.02 * LY_KM && sunKm < 2e4 * LY_KM) for (const o of this.namedStars) set.add(o)
    if (this.layers.galaxies && sunKm > 1.5e4 * LY_KM) for (const o of this.farObjects) set.add(o)
    return this.hiddenTypes.size ? [...set].filter((o) => !o.satType || !this.hiddenTypes.has(o.satType) || o.id === this.focusId || o.id === this.selectedId) : [...set]
  }
  near: SpaceObject[] = []
  namedStars: SpaceObject[] = []
  farObjects: SpaceObject[] = []

  render() {
    const t = this.clock.now()
    if (this.trip) {
      const { fromId, toId, start, ms } = this.trip
      const from = { ...this.trip.from, focus: this.registry.get(fromId)?.position(t) ?? this.trip.from.focus }
      const to = { ...this.trip.to, focus: this.registry.get(toId)?.position(t) ?? this.trip.to.focus }
      const s = (performance.now() - start) / ms
      this.view = flight(from, to)(s)
      if (s >= 1) { this.focusId = toId; this.trip = null }
    } else {
      let o = this.registry.get(this.focusId)
      const p = o?.position(t)
      if (!p && o) {
        // No data for this date: follow what it circles instead of drifting in empty space.
        while (o && !o.position(t)) o = o.parentId ? this.registry.get(o.parentId) : undefined
        if (o) { this.view = this.framing(o, t); this.focusId = o.id }
      }
      if (p) this.view = { ...this.view, focus: p }
    }
    const v = this.view, focal = this.focalPx
    this.aim()
    const sunKm = norm(v.focus) + v.distanceKm

    this.shown = []
    for (const o of this.candidates(sunKm)) {
      const p = o.position(t)
      if (!p) continue
      const at = toRender(p, v), s = this.project(at)
      this.shown.push({ o, at, ...s, radiusPx: o.radiusKm ? ((o.radiusKm / v.distanceKm) * focal) / norm(at) : 0 })
    }

    // Light comes from the star of whatever we are looking at.
    const star = this.systemStar(this.registry.get(this.trip?.toId ?? this.focusId)) ?? this.registry.get('sun')!
    this.light.position.set(...toRender(star.position(t)!, v))

    for (const b of this.bodies.values()) b.group.visible = false
    for (const g of this.glows.values()) g.visible = false
    for (const s of this.shown) {
      const radiusKm = s.o.radiusKm ?? (s.o.kind === 'star' ? 695700 : s.o.kind === 'exoplanet' || s.o.kind === 'exomoon' ? 6371 : 0)
      const px = radiusKm ? ((radiusKm / v.distanceKm) * focal) / norm(s.at) : 0
      if (s.o.kind === 'star') this.placeGlow(s, px * 7, s.o.id === 'sun' ? 26 : 16)
      else if (s.o.kind === 'galaxy' && s.o.spanKm && s.o.id !== 'milky-way') {
        const wide = ((s.o.spanKm / v.distanceKm) * focal) / norm(s.at)
        // Fade out when we are inside it, or the glow would fill the screen.
        this.placeGlow(s, wide * 1.2, 10, (this.facing.has(s.o.id) ? 0.4 : 0.75) * clamp01(2 - wide / this.h))
      }
      if (px < 0.8) continue
      if (!s.o.radiusKm) s.radiusPx = px
      let b = this.bodies.get(s.o.id)
      if (!b) { b = new BodyMesh(s.o); this.bodies.set(s.o.id, b); this.scene.add(b.group) }
      b.place(s.at, radiusKm / v.distanceKm, px, t)
    }
    const earth = this.registry.get('earth')!.position(t)!
    for (const c of this.crafts.values()) c.group.visible = false
    for (const s of this.shown) {
      const km = craftKm(s.o.id), px = km ? ((km / v.distanceKm) * focal) / norm(s.at) : 0
      if (px < 5) continue
      let c = this.crafts.get(s.o.id)
      if (!c) { c = new CraftMesh(s.o); this.crafts.set(s.o.id, c); this.scene.add(c.group) }
      c.place(s.at, v.distanceKm, t, earth)
      if (c.ready) s.radiusPx = px / 2
    }
    for (const [id, c] of this.crafts) {
      if (this.crafts.size <= 4) break
      if (!c.group.visible) { this.scene.remove(c.group); c.dispose(); this.crafts.delete(id) }
    }
    for (const [id, b] of this.bodies) {
      if (this.bodies.size <= 40) break
      if (!b.group.visible) { this.scene.remove(b.group); b.dispose(); this.bodies.delete(id) }
    }
    for (const [id, g] of this.glows) {
      if (this.glows.size <= 600) break
      if (!g.visible) { this.scene.remove(g); g.material.dispose(); this.glows.delete(id) }
    }
    this.placeOrbits(t)

    const solo = this.registry.get(this.focusId)
    for (const c of this.clouds) {
      const origin = c.origin(t)
      const on = origin && (!c.layer || this.layers[c.layer])
      const fade = on ? clamp01(c.fade(v, sunKm, this.clock)) : 0
      c.update?.(t, fade > 0.01)
      c.cloud.hide(solo ? (c.layer === 'stars' ? this.systemStar(solo)?.id ?? null : solo.id) : null)
      c.cloud.place(origin ?? [0, 0, 0], v, this.renderer.getPixelRatio(), fade)
    }
    this.renderer.render(this.scene, this.camera)
    this.drawOverlay()
    this.frames++
  }

  private placeGlow(s: Shown, sizePx: number, minPx: number, strength = 1) {
    let g = this.glows.get(s.o.id)
    if (!g) {
      g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowMap, color: s.o.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: strength }))
      g.frustumCulled = false
      this.glows.set(s.o.id, g)
      this.scene.add(g)
    }
    if (!(s.depth > 0) || strength < 0.01) return
    g.material.opacity = strength
    g.visible = true
    g.position.set(...s.at)
    g.scale.setScalar((Math.max(minPx, sizePx) * s.depth) / this.focalPx)
  }

  private placeOrbits(t: Date) {
    const wanted = new Set<string>(), routes = new Set<string>()
    for (const { o } of this.shown) {
      if (!o.journey || !(o.id === this.pathId || (this.layers.orbits && o.id === this.selectedId))) continue
      routes.add(o.id)
      let j = this.journeys.get(o.id)
      if (!j) { j = new JourneyLines(o, (id) => this.registry.get(id)); this.journeys.set(o.id, j); this.scene.add(j.group) }
      j.place(this.view, t)
    }
    for (const [id, j] of this.journeys) if (!routes.has(id)) { this.scene.remove(j.group); j.dispose(); this.journeys.delete(id) }
    for (const { o } of this.layers.orbits ? this.shown : []) {
      const parent = o.parentId ? this.registry.get(o.parentId) : undefined
      const strong = o.id === this.selectedId
      if (!parent || o.journey || o.kind === 'extragalactic' || (!strong && (o.importance < 0.25 || o.kind === 'station' || o.kind === 'probe' || o.id === 'hubble'))) continue
      wanted.add(o.id)
      let line = this.orbits.get(o.id)
      if (line?.stale(t)) { this.scene.remove(line.line); line.dispose(); line = undefined }
      if (!line) { line = new OrbitLine(o, parent, t); this.orbits.set(o.id, line); this.scene.add(line.line) }
      line.place(this.view, t, this.focalPx, strong)
    }
    for (const [id, l] of this.orbits) if (!wanted.has(id)) { this.scene.remove(l.line); l.dispose(); this.orbits.delete(id) }
  }

  /** Is this spot behind a large body that is nearer to us? */
  private covered(s: { x: number; y: number; depth: number }, self?: SpaceObject): boolean {
    return this.shown.some((b) => b.o !== self && b.radiusPx > 5 && b.depth > 0 && b.depth < s.depth && Math.hypot(b.x - s.x, b.y - s.y) < b.radiusPx * 0.98)
  }

  private markers: PickItem[] = []
  private drawOverlay() {
    const g = this.pen, byId = new Map(this.shown.map((s) => [s.o.id, s]))
    g.clearRect(0, 0, this.w, this.h)
    g.font = '500 12.5px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
    g.textBaseline = 'middle'
    this.markers = []
    const seen: Shown[] = []
    for (const s of this.shown) {
      if (!(s.depth > 0) || s.x < -200 || s.x > this.w + 200 || s.y < -200 || s.y > this.h + 200) continue
      const key = s.o.id === this.selectedId || s.o.id === this.focusId
      const parent = s.o.parentId ? byId.get(s.o.parentId) : undefined
      if (!key) {
        // Moons fold into their planet, and planets into their star, when too close together to tell apart.
        if (parent && parent.depth > 0 && Math.hypot(parent.x - s.x, parent.y - s.y) < 11) continue
        if (!this.layers.labels) { if (s.radiusPx > 3) this.markers.push({ id: s.o.id, x: s.x, y: s.y, importance: s.o.importance }); continue }
      }
      if (this.covered(s, s.o)) continue
      seen.push(s)
    }
    const width = (n: string) => { let w = this.widths.get(n); if (!w) this.widths.set(n, (w = g.measureText(n).width)); return w }
    const weight = (s: Shown) => (s.o.id === this.selectedId ? 3 : s.o.id === this.focusId ? 2 : s.o.importance)
    // Hundreds of moons only have a code for a name; those stay as dots until chosen.
    const named = (s: Shown) => !s.o.name.startsWith('S/')
    const offset = (s: Shown) => (s.radiusPx > 7 ? s.radiusPx * 0.72 + 6 : 9)
    const fits = placeLabels(seen.filter((s) => named(s) || weight(s) > 1).map((s) => ({ id: s.o.id, x: s.x + offset(s) - 12, y: s.y + (s.radiusPx > 7 ? -s.radiusPx * 0.72 : 0), w: width(s.o.name) + 18, importance: weight(s) })))
    for (const s of seen) {
      const chosen = s.o.id === this.selectedId, fit = fits.has(s.o.id)
      const a = chosen ? 1 : s.o.importance > 0.5 || s.o.id === this.focusId ? 0.95 : 0.7
      this.markers.push({ id: s.o.id, x: s.x, y: s.y, importance: s.o.importance })
      if (s.radiusPx <= 7) {
        g.globalAlpha = fit ? a : 0.45
        g.strokeStyle = g.fillStyle = chosen ? '#ffcf7a' : s.o.color ?? '#cdd6e6'
        g.lineWidth = chosen ? 2 : 1.4
        g.beginPath()
        g.arc(s.x, s.y, fit ? (chosen ? 7 : 4.5) : 2, 0, 7)
        if (fit) g.stroke()
        else g.fill()
      }
      if (!fit) continue
      const x = s.x + offset(s), y = s.y - (s.radiusPx > 7 ? s.radiusPx * 0.72 : 0)
      g.globalAlpha = a
      g.lineWidth = 3
      g.strokeStyle = 'rgba(5,7,13,.8)'
      g.strokeText(s.o.name, x, y)
      g.fillStyle = chosen ? '#ffcf7a' : '#e8edf7'
      g.fillText(s.o.name, x, y)
    }
    g.globalAlpha = 1
    this.drawRuler(g)
  }

  private drawRuler(g: CanvasRenderingContext2D) {
    if (!this.ruler?.to) return
    const t = this.clock.now(), { f, r, u, cx, cy } = this.basis
    const ends = [this.ruler.from, this.ruler.to].map((id) => this.registry.get(id)?.position(t))
    if (!ends[0] || !ends[1]) return
    const [a, b] = ends.map((p) => { const q = toRender(p!, this.view); return [r, u, f].map((e) => q[0] * e[0] + q[1] * e[1] + q[2] * e[2]) as Vec3 })
    const line = clipSegment(a, b, 1e-3)
    if (!line) return
    const [p, q] = line.map((e) => [cx + (e[0] / e[2]) * this.focalPx, cy - (e[1] / e[2]) * this.focalPx])
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (!(len > 1)) return
    // Keep the drawn part near the screen: canvases struggle with endpoints millions of pixels away.
    const cut = (from: number[], to: number[]) => { const s = Math.min(1, 6000 / Math.hypot(to[0] - from[0], to[1] - from[1])); return [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s] }
    const inside = (e: number[]) => Math.abs(e[0]) < 5000 && Math.abs(e[1]) < 5000
    const [s, e] = inside(p) ? [p, cut(p, q)] : inside(q) ? [cut(q, p), q] : [p, q]
    g.strokeStyle = '#ffcf7a'; g.lineWidth = 1.6; g.setLineDash([7, 5])
    g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(e[0], e[1]); g.stroke()
    g.setLineDash([])
  }

  pickAt(x: number, y: number, reach: number): string | null {
    const items: PickItem[] = [...this.markers]
    for (const s of this.shown) if (s.radiusPx > reach && s.depth > 0 && Math.hypot(s.x - x, s.y - y) < s.radiusPx) items.push({ id: s.o.id, x: x + reach * 0.99, y, importance: 0.4 })
    for (const c of this.clouds) {
      if (c.pickable === false || c.cloud.opacity < 0.15) continue
      const { local, ids, points } = c.cloud, k = points.scale.x, o = points.position
      for (let n = 0; n < ids.length; n++) {
        if (n === c.cloud.hiddenIndex || c.cloud.isOff(n) || (local[n * 3] === 0 && local[n * 3 + 1] === 0)) continue
        const s = this.project([o.x + local[n * 3] * k, o.y + local[n * 3 + 1] * k, o.z + local[n * 3 + 2] * k])
        if (Math.abs(s.x - x) < reach && Math.abs(s.y - y) < reach && !this.covered(s)) items.push({ id: ids[n], x: s.x, y: s.y, importance: 0.05 })
      }
    }
    return pick(items, x, y, reach)
  }
}

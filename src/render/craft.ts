import * as THREE from 'three'
import { norm, scale, sub } from '../core/frames'
import { inSunlight } from '../core/passes'
import type { SpaceObject, Vec3 } from '../core/types'

interface Spec {
  /** Widest part, metres. */
  sizeM: number
  /** NASA model, and which of its measurements (axis, metres) sets the scale. */
  file?: string; fit?: [0 | 1 | 2, number]
  centre?: Vec3
  build?: () => THREE.Object3D
  /** Model direction that points at `aim`, and the one that points sideways (ecliptic north, or along the orbit). */
  front: Vec3; side: Vec3; aim: 'earth' | 'sun' | 'down' | 'away'
  /** Extra turn when we arrive, so its best side shows. */
  turn?: number
}
const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1]

const mat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, side: THREE.DoubleSide })
function kit() {
  const g = new THREE.Group(), M = { gold: mat('#c79a3f'), white: mat('#e6e8ea'), dark: mat('#33363d'), panel: mat('#2b3f86') }
  type Paint = keyof typeof M
  const add = (geo: THREE.BufferGeometry, m: Paint, at: Vec3, turn: Vec3 = [0, 0, 0]) => { const x = new THREE.Mesh(geo, M[m]); x.position.set(...at); x.rotation.set(...turn); g.add(x) }
  return {
    g,
    box: (m: Paint, size: Vec3, at: Vec3) => add(new THREE.BoxGeometry(...size), m, at),
    /** A tube lying along x, y or z. */
    tube: (m: Paint, r: number, long: number, at: Vec3, axis: 'x' | 'y' | 'z' = 'y', r2 = r) => add(new THREE.CylinderGeometry(r2, r, long, 32), m, at, axis === 'x' ? [0, 0, -Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]),
    /** A dish opening towards +x. */
    dish: (r: number, at: Vec3) => add(new THREE.LatheGeometry([0, 0.25, 0.5, 0.75, 1].map((q) => new THREE.Vector2(q * r, q * q * r * 0.35)), 40), 'white', at, [0, 0, -Math.PI / 2]),
  }
}
/** Two wings of solar panels along z, facing +x. */
const wings = (k: ReturnType<typeof kit>, span: number, wide: number, root: number, pieces: number) => {
  const long = (span / 2 - root) / pieces
  for (const s of [1, -1]) for (let n = 0; n < pieces; n++) k.box('panel', [0.06, wide, long * 0.95], [0, 0, s * (root + long * (n + 0.5))])
}
const BUILD: Record<string, () => THREE.Object3D> = {
  'new-horizons': () => { const k = kit(); k.box('gold', [0.7, 2.1, 1.9], [0, 0, 0]); k.dish(1.05, [0.45, 0, 0]); k.tube('dark', 0.21, 1.1, [0, 0, -1.6], 'z'); return k.g },
  'solar-orbiter': () => { const k = kit(); k.box('gold', [2.3, 2.5, 2.4], [-0.3, 0, 0]); k.box('dark', [0.3, 3.1, 3], [1.1, 0, 0]); wings(k, 18, 1.2, 1.9, 3); k.tube('dark', 0.05, 4.4, [-3.6, 0, 0], 'x'); return k.g },
  lucy: () => { const k = kit(); k.box('gold', [1.8, 2.4, 1.6], [0, -1.6, 0]); for (const s of [1, -1]) k.tube('panel', 3.65, 0.06, [0, 0, s * 4.7], 'x'); k.tube('dark', 0.08, 2.4, [0, 0, 0], 'z'); k.dish(1, [1, -1.6, 0]); return k.g },
  psyche: () => { const k = kit(); k.box('white', [2.4, 4.9, 2.2], [0, 0, 0]); wings(k, 24.8, 2.4, 2.6, 4); for (const s of [1, -1]) for (const u of [1, -1]) k.box('panel', [0.06, 2.4, 2.1], [0, u * 2.45, s * 8]); k.dish(1, [1.3, 0, 0]); return k.g },
  'europa-clipper': () => { const k = kit(); k.tube('gold', 0.8, 4.4, [0, 0, 0]); k.box('white', [1.9, 1.5, 1.9], [0, -1.7, 0]); wings(k, 30.5, 4.1, 1.6, 5); k.dish(1.5, [1, 0.6, 0]); k.tube('dark', 0.05, 8.5, [-4.6, 1.8, 0], 'x'); return k.g },
  juice: () => { const k = kit(); k.box('dark', [2.6, 3.4, 2.6], [0, 0, 0]); wings(k, 27.1, 2.6, 2.4, 5); for (const s of [1, -1]) for (const u of [1, -1]) k.box('panel', [0.06, 2.4, 2.1], [0, u * 2.55, s * 9.1]); k.dish(1.25, [1.4, 0, 0]); k.tube('dark', 0.05, 10, [-6.2, 1.2, 0], 'x'); return k.g },
  tiangong: () => {
    const k = kit()
    // Tianhe lies along the orbit; Wentian and Mengtian stick out either side, with the big panels at their ends.
    k.tube('white', 2.1, 9, [0, -2, 0]); k.tube('white', 1.4, 6, [0, 5.2, 0]); k.tube('white', 1.4, 8.8, [0, -11, 0])
    for (const s of [1, -1]) {
      k.tube('white', 2.1, 15, [0, 9.5, s * 9.2], 'z')
      for (const u of [1, -1]) { k.box('panel', [0.08, 23, 4.2], [0, 9.5 + u * 13, s * 18]); k.box('panel', [0.08, 2.6, 10], [0.4, 3.5, s * 8.5]); k.box('panel', [0.08, 2, 7], [0, -12, s * 5.4]) }
    }
    return k.g
  },
}
const made = (id: string, sizeM: number, aim: Spec['aim'], front = X, side = Y): Spec => ({ sizeM, aim, front, side, build: BUILD[id] })
export const CRAFT: Record<string, Spec> = {
  iss: { file: 'iss', sizeM: 109, fit: [2, 109], front: X, side: Y, aim: 'down' },
  hubble: { file: 'hubble', sizeM: 13.2, fit: [1, 13.2], front: Y, side: X, aim: 'away' },
  webb: { file: 'webb', sizeM: 21.2, fit: [2, 21.2], front: [0, -1, 0], side: Z, aim: 'sun', turn: 1.35 },
  'voyager-1': { file: 'voyager', sizeM: 12.6, fit: [0, 3.7], front: Y, side: Z, aim: 'earth' },
  'voyager-2': { file: 'voyager', sizeM: 12.6, fit: [0, 3.7], front: Y, side: Z, aim: 'earth' },
  'pioneer-10': { file: 'pioneer', sizeM: 8.3, fit: [1, 8.25], front: [0, 0, -1], side: Y, aim: 'earth' },
  'pioneer-11': { file: 'pioneer', sizeM: 8.3, fit: [1, 8.25], front: [0, 0, -1], side: Y, aim: 'earth' },
  juno: { file: 'juno', sizeM: 20.1, fit: [2, 14.6], centre: [0, 1, 0], front: Y, side: Z, aim: 'earth' },
  'parker-solar-probe': { file: 'parker', sizeM: 6.6, fit: [0, 5.75], front: [0, 0, -1], side: Y, aim: 'sun', turn: 0.6 },
  'new-horizons': made('new-horizons', 3.2, 'earth'), 'solar-orbiter': made('solar-orbiter', 18, 'sun'), lucy: made('lucy', 16.7, 'sun'),
  psyche: made('psyche', 24.8, 'sun'), 'europa-clipper': made('europa-clipper', 30.5, 'sun'), juice: made('juice', 27.1, 'sun'), tiangong: made('tiangong', 55, 'down'),
}
export const craftKm = (id: string) => (CRAFT[id] ? CRAFT[id].sizeM / 1000 : 0)
export function craftNote(id: string): string | null {
  const c = CRAFT[id]
  if (!c) return null
  const twin = id === 'pioneer-11' ? ' It shows its twin, Pioneer 10.' : ''
  return `${c.file ? `The 3D model is from NASA.${twin}` : 'We found no free 3D model, so its 3D shape is a simple illustration built from published sizes.'} Which way it is turned is our best guess.`
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: Vec3) => scale(a, 1 / (norm(a) || 1))
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
function frame(front: Vec3, side: Vec3): THREE.Matrix4 {
  const f = unit(front), s = unit(sub(side, scale(f, dot(side, f)))), w = cross(f, s)
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(...f), new THREE.Vector3(...s), new THREE.Vector3(...w))
}
/** Turns model directions into chart directions. */
export function craftTurn(o: SpaceObject, t: Date, earth: Vec3): THREE.Matrix4 {
  const c = CRAFT[o.id], p = o.position(t)!
  const around = o.aroundEarth?.(t), soon = o.aroundEarth?.(new Date(+t + 1000))
  let front: Vec3 = scale(p, -1), side: Vec3 = Z
  if (c.aim === 'earth') front = sub(earth, p)
  if (c.aim === 'down' && around && soon) { front = scale(around, -1); side = sub(soon, around) }
  // Hubble turns to face its targets; here it looks up and away from the Sun, as it always must.
  if (c.aim === 'away') { front = [...scale(unit(p), 0.6)] as Vec3; front[2] += 0.8; side = unit(p) }
  return frame(front, side).multiply(frame(c.front, c.side).transpose())
}

type Loader = import('three/addons/loaders/GLTFLoader.js').GLTFLoader
let loader: Promise<Loader> | null = null
const getLoader = () => (loader ??= Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  .then(([g, m]) => new g.GLTFLoader().setMeshoptDecoder(m.MeshoptDecoder)))

/** A spacecraft at its real size. The model is fetched when first needed. */
export class CraftMesh {
  readonly group = new THREE.Group()
  ready = false
  private paints: [THREE.MeshStandardMaterial, THREE.Color][] = []
  private gone = false
  private o: SpaceObject
  constructor(o: SpaceObject) {
    this.o = o
    this.group.matrixAutoUpdate = false
    const c = CRAFT[o.id]
    if (c.build) this.use(c.build(), c)
    else getLoader().then((l) => l.loadAsync(`${import.meta.env.BASE_URL}models/${c.file}.glb`)).then((g) => { if (!this.gone) this.use(g.scene, c) })
      .catch((e) => { loader = null; console.warn(`The 3D model of ${o.name} could not be loaded:`, e) })
  }
  private use(model: THREE.Object3D, c: Spec) {
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()).toArray(), mid = c.build ? [0, 0, 0] : c.centre ?? box.getCenter(new THREE.Vector3()).toArray()
    const holder = new THREE.Group()
    model.position.sub(new THREE.Vector3(...(mid as Vec3)))
    holder.add(model)
    holder.scale.setScalar(c.fit ? c.fit[1] / size[c.fit[0]] : 1)
    const seen = new Set<THREE.Material>()
    model.traverse((x) => {
      if (!(x instanceof THREE.Mesh)) return
      x.frustumCulled = false
      for (const m of [x.material].flat() as THREE.MeshStandardMaterial[]) {
        if (seen.has(m) || !m.color) continue
        seen.add(m)
        // Shiny metal looks black with nothing around to reflect, so everything is drawn matt with a little light of its own.
        m.metalness = 0; m.roughness = Math.max(0.6, m.roughness ?? 1)
        m.emissive.copy(m.color); m.emissiveMap = m.map; m.emissiveIntensity = 0.16
        this.paints.push([m, m.color.clone()])
      }
    })
    this.group.add(holder)
    this.ready = true
  }
  place(at: Vec3, distanceKm: number, t: Date, earth: Vec3) {
    this.group.visible = this.ready
    if (!this.ready) return
    const around = this.o.aroundEarth?.(t), lit = !around || inSunlight(around, scale(earth, -1))
    for (const [m, c] of this.paints) m.color.copy(c).multiplyScalar(lit ? 1 : 0.06)
    const k = 0.001 / distanceKm
    this.group.matrix.copy(craftTurn(this.o, t, earth)).scale(new THREE.Vector3(k, k, k)).setPosition(...at)
    this.group.matrixWorldNeedsUpdate = true
  }
  dispose() {
    this.gone = true
    this.group.traverse((x) => { if (x instanceof THREE.Mesh) { x.geometry.dispose(); for (const m of [x.material].flat() as THREE.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose() } } })
  }
}

import { Body, RotationAxis } from 'astronomy-engine'
import * as THREE from 'three'
import { equatorialToEcliptic } from '../core/frames'
import type { SpaceObject, Vec3 } from '../core/types'

const BASE = import.meta.env.BASE_URL
export const REAL_SURFACE = new Set(['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'])
const AXIS: Record<string, Body> = {
  sun: Body.Sun, mercury: Body.Mercury, venus: Body.Venus, earth: Body.Earth, moon: Body.Moon, mars: Body.Mars,
  jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune, pluto: Body.Pluto,
}
const sphere = new THREE.SphereGeometry(1, 96, 64)
const loader = new THREE.TextureLoader()

function loadTexture(name: string, onReady: (t: THREE.Texture) => void) {
  loader.load(`${BASE}textures/${name}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; onReady(t) }, undefined,
    () => console.warn(`Picture for ${name} is missing; showing a plain colour instead.`))
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
/** An invented but repeatable surface for worlds we have no picture of. */
function madeUpSurface(o: SpaceObject): THREE.Texture {
  const W = 256, H = 128
  let seed = hash(o.id)
  const rnd = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9; return ((seed ^ (seed >>> 13)) >>> 0) / 2 ** 32 }
  const banded = (o.radiusKm ?? 0) > 20000
  const layers = [6, 14, 34].map((n) => ({ n, v: Float32Array.from({ length: (n + 1) * (n + 1) }, rnd) }))
  const noise = (u: number, v: number) => layers.reduce((sum, l, k) => {
    const x = u * l.n, y = v * l.n, x0 = Math.floor(x) % l.n, y0 = Math.min(l.n - 1, Math.floor(y)), x1 = (x0 + 1) % l.n
    const fx = x - Math.floor(x), fy = y - y0, at = (a: number, b: number) => l.v[b * (l.n + 1) + a]
    return sum + ((at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x1, y0 + 1) * fx) * fy) * [0.55, 0.3, 0.15][k]
  }, 0)
  const c = new THREE.Color(o.color ?? '#a8a49c').convertLinearToSRGB()
  const data = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = banded ? noise((x / W) * 0.15 + 0.2, y / H) : noise(x / W, y / H)
    const k = 0.62 + n * 0.75
    data.set([c.r, c.g, c.b].map((q) => Math.min(255, q * 255 * k)).concat(255), (y * W + x) * 4)
  }
  const t = new THREE.DataTexture(data, W, H)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

function ring(inner: number, outer: number, material: THREE.Material): THREE.Mesh {
  const g = new THREE.RingGeometry(inner, outer, 160, 1)
  const pos = g.attributes.position, uv = g.attributes.uv
  for (let k = 0; k < pos.count; k++) uv.setXY(k, (Math.hypot(pos.getX(k), pos.getY(k)) - inner) / (outer - inner), 0.5)
  const m = new THREE.Mesh(g, material)
  m.rotation.x = Math.PI / 2
  return m
}

export class BodyMesh {
  readonly group = new THREE.Group()
  private textured = false
  private material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
  private o: SpaceObject
  constructor(o: SpaceObject) {
    this.o = o
    const glows = o.kind === 'star'
    this.material = glows ? new THREE.MeshBasicMaterial({ color: o.color }) : new THREE.MeshStandardMaterial({ color: o.color, roughness: 1, metalness: 0 })
    this.group.add(new THREE.Mesh(sphere, this.material))
    if (o.id === 'earth') this.nightLights(this.material as THREE.MeshStandardMaterial)
    if (o.id === 'uranus') {
      const m = new THREE.MeshBasicMaterial({ color: '#8fa3ad', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
      for (const km of [41837, 44718, 45661, 47176, 47627, 51149]) this.group.add(ring((km - 60) / o.radiusKm!, (km + 60) / o.radiusKm!, m))
    }
  }
  /** City lights glow only on the side turned away from the Sun. */
  private nightLights(m: THREE.MeshStandardMaterial) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if NUM_POINT_LIGHTS > 0
          totalEmissiveRadiance *= 1.0 - smoothstep(-0.12, 0.08, dot(normal, normalize(pointLights[0].position + vViewPosition)));
        #endif`)
    }
  }
  private addAir() {
    loadTexture('earth-night', (t) => { const m = this.material as THREE.MeshStandardMaterial; m.emissiveMap = t; m.emissive.set('#ffd9a0'); m.emissiveIntensity = 1.3; m.needsUpdate = true })
    loadTexture('earth-clouds', (t) => {
      const clouds = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: '#fff', alphaMap: t, transparent: true, opacity: 0.8, depthWrite: false, roughness: 1 }))
      clouds.scale.setScalar(1.003)
      this.group.add(clouds)
    })
    const air = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vP;
void main() { vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = normalize(p.xyz); gl_Position = projectionMatrix * p;
#include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vN; varying vec3 vP;
void main() {
#include <logdepthbuf_fragment>
gl_FragColor = vec4(0.35, 0.62, 1.0, 1.0) * clamp(pow(max(dot(vN, vP), 0.0) * 3.2, 1.6), 0.0, 0.55); }`,
    }))
    air.scale.setScalar(1.022)
    this.group.add(air)
  }
  /** Pictures load only once the body is big enough on screen to need them. */
  private addTexture() {
    this.textured = true
    const apply = (t: THREE.Texture) => { this.material.map = t; this.material.color.set('#fff'); this.material.needsUpdate = true }
    if (REAL_SURFACE.has(this.o.id)) loadTexture(this.o.id, apply)
    else if (this.o.kind !== 'star') apply(madeUpSurface(this.o))
    if (this.o.id === 'earth') this.addAir()
    if (this.o.id === 'saturn') {
      loadTexture('saturn-ring', (map) => this.group.add(ring(74500 / this.o.radiusKm!, 136780 / this.o.radiusKm!,
        new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false }))))
    }
  }
  place(at: Vec3, scale: number, radiusPx: number, t: Date) {
    if (!this.textured && radiusPx > 10) this.addTexture()
    this.group.visible = true
    this.group.position.set(...at)
    this.group.scale.setScalar(scale)
    const m = orientation(this.o.id, t)
    if (m) this.group.quaternion.setFromRotationMatrix(m)
    else this.group.rotation.x = Math.PI / 2
  }
}

const matrix = new THREE.Matrix4()
/** Points north and the zero meridian the right way, using the official rotation formulas. */
function orientation(id: string, t: Date): THREE.Matrix4 | null {
  const body = AXIS[id]
  if (!body) return null
  const a = RotationAxis(body, t)
  const ra = (a.ra * Math.PI) / 12, w = (a.spin * Math.PI) / 180
  const n: Vec3 = [a.north.x, a.north.y, a.north.z]
  const q: Vec3 = [-Math.sin(ra), Math.cos(ra), 0]
  const m: Vec3 = [n[1] * q[2] - n[2] * q[1], n[2] * q[0] - n[0] * q[2], n[0] * q[1] - n[1] * q[0]]
  const x: Vec3 = [0, 1, 2].map((k) => q[k] * Math.cos(w) + m[k] * Math.sin(w)) as Vec3
  const X = new THREE.Vector3(...equatorialToEcliptic(x)).normalize(), Y = new THREE.Vector3(...equatorialToEcliptic(n)).normalize()
  return matrix.makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y))
}

/** Soft round glow used for the Sun, stars and galaxies. */
export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, a] of [[0, 1], [0.12, 0.55], [0.3, 0.2], [0.6, 0.05], [1, 0]] as const) grad.addColorStop(at, `rgba(255,255,255,${a})`)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

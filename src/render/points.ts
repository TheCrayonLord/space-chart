import * as THREE from 'three'
import type { View } from '../core/camera'
import { toRender } from '../core/camera'
import type { Vec3 } from '../core/types'

const VERT = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 tint; attribute float size;
uniform float uScale; varying vec3 vTint; varying float vSoft;
void main() {
  vTint = tint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(size * uScale, 1.0);
  vSoft = min(size * uScale, 1.0);
  #include <logdepthbuf_vertex>
}`
const FRAG = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uOpacity; varying vec3 vTint; varying float vSoft;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(vTint, uOpacity * vSoft * (1.0 - smoothstep(0.25, 0.5, d)));
}`

/** Thousands of dots that share one origin, so their own coordinates stay small enough for the graphics card. */
export class Cloud {
  readonly points: THREE.Points
  readonly local: Float32Array
  opacity = 0
  private geometry = new THREE.BufferGeometry()
  private material: THREE.ShaderMaterial
  private hidden = -1
  private kept: [number, number, number] = [0, 0, 0]
  readonly ids: string[]
  readonly unitKm: number

  constructor(ids: string[], unitKm: number, local: Float32Array, colors: string[], sizes: number[], glow = true) {
    this.ids = ids; this.unitKm = unitKm; this.local = local
    const tint = new Float32Array(ids.length * 3), c = new THREE.Color()
    colors.forEach((s, k) => { c.set(s).convertLinearToSRGB().toArray(tint, k * 3) })
    this.geometry.setAttribute('position', new THREE.BufferAttribute(local, 3))
    this.geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3))
    this.geometry.setAttribute('size', new THREE.BufferAttribute(Float32Array.from(sizes), 1))
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 1 }, uOpacity: { value: 1 } },
    })
    this.points = new THREE.Points(this.geometry, this.material)
    this.points.frustumCulled = false
    this.points.visible = false
  }
  /** Tell the graphics card that `local` changed. */
  touch() { this.geometry.attributes.position.needsUpdate = true }
  /** Hides the dot of an object that is drawn properly elsewhere. */
  hide(id: string | null) {
    const k = id === null ? -1 : this.ids.indexOf(id)
    if (k === this.hidden) return
    if (this.hidden >= 0) this.local.set(this.kept, this.hidden * 3)
    if (k >= 0) {
      this.kept = [this.local[k * 3], this.local[k * 3 + 1], this.local[k * 3 + 2]]
      this.local.set([0, 0, 0], k * 3)
    }
    this.hidden = k
    this.touch()
  }
  get hiddenIndex() { return this.hidden }
  place(origin: Vec3, v: View, pixelRatio: number, opacity: number) {
    this.opacity = opacity
    this.points.visible = opacity > 0.01
    this.points.position.set(...toRender(origin, v))
    this.points.scale.setScalar(this.unitKm / v.distanceKm)
    this.material.uniforms.uScale.value = pixelRatio
    this.material.uniforms.uOpacity.value = opacity
  }
}

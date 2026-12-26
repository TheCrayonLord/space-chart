import type { Layers } from '../render/scene'
import { h } from './dom'

const NAMES: [keyof Layers, string][] = [
  ['satellites', 'Satellites'], ['orbits', 'Orbit lines'], ['labels', 'Labels'], ['asteroids', 'Asteroids and comets'], ['stars', 'Stars'], ['galaxies', 'Galaxies'],
]
export function createLayers(root: HTMLElement, layers: Layers) {
  root.append(...NAMES.map(([k, name]) => {
    const box = h('input', { type: 'checkbox', checked: layers[k], onchange: () => { layers[k] = box.checked } })
    return h('label', { class: 'switch' }, box, name)
  }))
}

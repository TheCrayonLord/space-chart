import { formatLightTime, pickScale } from '../core/units'
import { h } from './dom'

export function createScaleBar(root: HTMLElement) {
  const bar = h('div', { class: 'scale-line' }), label = h('span', { class: 'scale-label' }), light = h('span', { class: 'scale-light' })
  root.append(h('div', { class: 'scale-text' }, label, light), bar)
  let last = 0
  return (kmPerPixel: number) => {
    if (Math.abs(kmPerPixel / last - 1) < 1e-4) return
    last = kmPerPixel
    const s = pickScale(kmPerPixel, Math.min(200, window.innerWidth * 0.4))
    bar.style.width = `${s.px}px`
    label.textContent = s.label
    light.textContent = s.km >= 29979 && s.km < 9.4e12 ? `light takes ${formatLightTime(s.km).replace('light-', '')}` : ''
  }
}

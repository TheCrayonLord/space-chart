import type { Registry } from '../catalog/registry'
import { liveFacts } from '../content/facts'
import { h } from './dom'

export const TOUR_STOPS = ['iss', 'moon', 'mars', 'sun', 'jupiter', 'saturn', 'pluto', 'voyager-1', 'exo-proxima-cen-b', 'exo-trappist-1-e', 'milky-way', 'm31', 'm87-star', 'earendel']
const STAY_MS = 11000

/** Flies outward from the Space Station to the farthest known star, showing how the distances grow. */
export function createTour(root: HTMLElement, opt: { registry: Registry; now: () => Date; fly: (id: string) => void; read: (id: string) => void; auto: () => boolean }) {
  let at = -1, timer = 0
  const stops = () => TOUR_STOPS.filter((id) => opt.registry.get(id))
  const title = h('strong'), text = h('span')
  const next = h('button', { type: 'button', onclick: () => go(at + 1) }, 'Next')
  root.append(h('div', { class: 'tour-text', 'aria-live': 'polite' }, title, text), h('div', { class: 'tour-buttons' },
    h('button', { type: 'button', onclick: () => go(at - 1) }, 'Back'), next,
    h('button', { type: 'button', onclick: () => { const id = stops()[at]; stop(); opt.read(id) } }, 'Read more'),
    h('button', { type: 'button', onclick: () => stop() }, 'End tour')))
  function go(k: number) {
    const list = stops()
    clearTimeout(timer)
    if (k >= list.length) { stop(); return }
    at = Math.max(0, k)
    const o = opt.registry.get(list[at])!
    const [far, light] = liveFacts(o, opt.registry, opt.now())
    title.textContent = o.name
    text.textContent = far.label === 'Position' ? far.value : `${far.label === 'Height above Earth' ? `${far.value} above Earth` : `${far.value} from Earth`}${light ? `. Light takes ${light.value}.` : '.'}`
    next.textContent = at === list.length - 1 ? 'Finish' : 'Next'
    root.hidden = false
    document.body.classList.add('touring')
    opt.fly(o.id)
    if (opt.auto()) timer = window.setTimeout(() => { if (at < list.length - 1) go(at + 1) }, STAY_MS)
  }
  function stop() { clearTimeout(timer); root.hidden = true; at = -1; document.body.classList.remove('touring') }
  return { start: () => go(0), stop, /** Stops moving on by itself, so someone can read. */ hold: () => clearTimeout(timer), get running() { return at >= 0 } }
}

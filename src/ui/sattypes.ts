import { SAT_TYPES, type SatType } from '../catalog/satellite-groups'
import { h } from './dom'

/** Tick boxes that show or hide satellites by what they are for. */
export function createSatTypes(root: HTMLElement, opt: { hidden: Set<SatType>; changed: () => void; only: (id: SatType) => void }) {
  const counts = new Map<SatType, HTMLElement>(), boxes = new Map<SatType, HTMLInputElement>()
  const sync = () => { for (const [id, b] of boxes) b.checked = !opt.hidden.has(id); opt.changed() }
  const all = (hide: boolean) => { opt.hidden.clear(); if (hide) SAT_TYPES.forEach((t) => opt.hidden.add(t.id)); sync() }
  root.append(...SAT_TYPES.map((t) => {
    const n = h('span', { class: 'count' }), box = h('input', { type: 'checkbox', checked: true, onchange: () => { if (box.checked) opt.hidden.delete(t.id); else opt.hidden.add(t.id); opt.changed() } })
    counts.set(t.id, n); boxes.set(t.id, box)
    return h('div', { class: 'sat-type' }, h('label', { class: 'switch' }, box, h('i', { style: `background:${t.color}` }), h('span', {}, t.name, ' ', n)),
      h('button', { type: 'button', class: 'link', 'aria-label': `Show only ${t.name}`, onclick: () => { all(true); opt.hidden.delete(t.id); sync(); opt.only(t.id) } }, 'Only'))
  }), h('div', { class: 'chips' }, h('button', { type: 'button', onclick: () => all(false) }, 'Show all'), h('button', { type: 'button', onclick: () => all(true) }, 'Hide all')),
  h('p', { class: 'hint' }, 'Sorted using CelesTrak’s lists and satellite names. “Everything else” includes military, amateur and test satellites.'))
  return (n: Map<SatType, number>) => { for (const [id, el] of counts) el.textContent = (n.get(id) ?? 0).toLocaleString('en-US') }
}

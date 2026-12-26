import type { Registry } from '../catalog/registry'
import { KIND_NAMES } from '../content/facts'
import type { SpaceObject } from '../core/types'
import { h } from './dom'

export interface JumpOptions { registry: Registry; go: (id: string) => void }
const byName = (a: SpaceObject, b: SpaceObject) => b.importance - a.importance || a.name.localeCompare(b.name, 'en', { numeric: true })
const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
const DWARFS = ['ceres', 'pluto', 'haumea', 'makemake', 'eris']
const CRAFT = ['iss', 'tiangong', 'hubble', 'webb', 'voyager-1', 'voyager-2', 'pioneer-10', 'pioneer-11', 'new-horizons', 'parker-solar-probe', 'solar-orbiter', 'juno', 'lucy', 'psyche', 'europa-clipper', 'juice']

export function createJumpList(search: HTMLInputElement, results: HTMLElement, groups: HTMLElement, opt: JumpOptions) {
  const item = (o: SpaceObject, note?: string) =>
    h('button', { type: 'button', class: 'item', 'data-id': o.id, onclick: () => opt.go(o.id) }, h('i', { style: `background:${o.color ?? '#ccc'}` }), o.name, note && h('small', {}, note))
  const pickAll = (ids: string[]) => ids.flatMap((id) => opt.registry.get(id) ?? [])

  /** A row that opens to show what circles it. Its contents are made only when opened. */
  const branch = (o: SpaceObject) => {
    const kids = opt.registry.children(o.id).filter((c) => c.kind === 'moon' || c.kind === 'exoplanet' || c.kind === 'extragalactic' || c.kind === 'exomoon').sort(byName)
    if (!kids.length) return item(o)
    const list = h('div', { class: 'kids-list' })
    const word = o.kind === 'star' ? 'planet' : o.kind === 'galaxy' ? 'object' : 'moon'
    return h('div', { class: 'branch' }, item(o),
      h('details', { ontoggle: () => { if (!list.childElementCount) list.append(...kids.map((c) => item(c))) } }, h('summary', {}, `${kids.length} ${word}${kids.length > 1 ? 's' : ''}`), list))
  }
  const group = (name: string, rows: Node[], open = false, note?: string) =>
    rows.length ? h('details', { class: 'group', open, 'data-group': name }, h('summary', {}, name), note && h('p', { class: 'hint' }, note), ...rows) : null

  function build() {
    const opened = new Set([...groups.querySelectorAll<HTMLDetailsElement>('details.group[open]')].map((d) => d.dataset.group))
    const first = !groups.childElementCount
    const isOpen = (n: string) => (first ? n === 'Solar system' : opened.has(n))
    const all = [...opt.registry.all()]
    const famous = all.filter((o) => (o.kind === 'asteroid' || o.kind === 'comet') && o.importance > 0.4).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
    const starIds = ['Proxima Centauri', 'TRAPPIST-1', "Barnard's Star", '55 Cnc', '51 Peg', 'Kepler-186', 'Kepler-452', 'Kepler-16', 'K2-18', 'TOI-700', 'HD 189733', 'WASP-76', 'Rigil Kentaurus', 'Sirius', 'Vega', 'Polaris', 'Betelgeuse', 'Rigel', 'Antares']
    const stars = starIds.flatMap((n) => { const o = opt.registry.search(n, 8).find((x) => x.kind === 'star'); return o ? [o] : [] })
    const far = all.filter((o) => o.kind === 'galaxy' && o.importance > 0.5)
    const lone = all.filter((o) => o.kind === 'extragalactic' && !o.parentId)
    const moons = all.filter((o) => o.kind === 'exomoon')
    const count = (k: string) => all.filter((o) => o.kind === k).length.toLocaleString('en-US')
    groups.replaceChildren(...[
      group('Solar system', [...pickAll(['sun']).map((o) => item(o)), ...pickAll(PLANETS).map(branch), h('h4', {}, 'Dwarf planets'), ...pickAll(DWARFS).map(branch)], isOpen('Solar system')),
      group('Spacecraft and stations', pickAll(CRAFT).map((o) => item(o)), isOpen('Spacecraft and stations'), all.length > 20000 ? `Search above to find any of ${count('satellite')} active satellites.` : undefined),
      group('Asteroids and comets', famous.map((o) => item(o)), isOpen('Asteroids and comets'), `A few of the best known. Search above for ${(Number(count('asteroid').replace(',', '')) + Number(count('comet').replace(',', ''))).toLocaleString('en-US')} more.`),
      group('Other solar systems', [...stars.map(branch), ...(moons.length ? [h('h4', {}, 'Possible moons, none confirmed'), ...moons.map((o) => item(o))] : [])], isOpen('Other solar systems'), `Search above to find any of ${count('exoplanet')} planets.`),
      group('Other galaxies', [...far.map(branch), ...(lone.length ? [h('h4', {}, 'Farther still'), ...lone.map((o) => item(o))] : [])], isOpen('Other galaxies')),
    ].filter((x): x is HTMLDetailsElement => !!x))
  }

  let active = -1
  const mark = (k: number) => {
    const rows = [...results.querySelectorAll<HTMLElement>('.item')]
    active = rows.length ? (k + rows.length) % rows.length : -1
    rows.forEach((r, n) => r.classList.toggle('active', n === active))
    rows[active]?.scrollIntoView({ block: 'nearest' })
  }
  function run() {
    const q = search.value.trim()
    results.hidden = !q
    groups.hidden = !!q
    if (!q) return
    const hits = opt.registry.search(q, 40)
    results.replaceChildren(...(hits.length ? hits.map((o) => {
      const parent = o.parentId ? opt.registry.get(o.parentId) : undefined
      return item(o, KIND_NAMES[o.kind] + (parent && parent.id !== 'sun' && o.kind !== 'satellite' ? ` · ${parent.name}` : ''))
    }) : [h('p', { class: 'hint' }, `Nothing found for “${q}”.`)]))
    mark(0)
  }
  search.addEventListener('input', run)
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); mark(active + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mark(active - 1) }
    else if (e.key === 'Enter') { results.querySelectorAll<HTMLElement>('.item')[active]?.click() }
    else if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; run() }
  })
  groups.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const rows = [...groups.querySelectorAll<HTMLElement>('.item, summary')].filter((x) => x.offsetParent)
    const k = rows.indexOf(document.activeElement as HTMLElement)
    if (k < 0) return
    e.preventDefault()
    rows[Math.min(rows.length - 1, Math.max(0, k + (e.key === 'ArrowDown' ? 1 : -1)))].focus()
  })
  return { build, refresh: () => { build(); if (search.value.trim()) run() } }
}

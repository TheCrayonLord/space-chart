import type { Registry } from '../catalog/registry'
import { allFacts, KIND_NAMES, liveFacts, mergeFacts, summary } from '../content/facts'
import type { Story } from '../content/stories'
import type { Fact, SpaceObject } from '../core/types'
import { REAL_SURFACE } from '../render/bodies'
import { createAhead } from './ahead'
import { CRAFT, craftNote } from '../render/craft'
import { JOURNEYS, type Moment } from '../content/journeys'
import { h } from './dom'
import { journeySection } from './replay'

export interface InfoOptions {
  registry: Registry; now: () => Date; story: (id: string) => Story | undefined
  canGo: (id: string) => boolean
  isHere: (id: string) => boolean
  setDate: (d: Date, realTime?: boolean) => void
  measure: (id: string) => void
  closeUp: (id: string) => void
  replay: (o: SpaceObject) => void
  look: (o: SpaceObject, m: Moment) => void
  go: (id: string) => void; close: () => void
}
const niceDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function createInfoTab(root: HTMLElement, opt: InfoOptions) {
  let shown: SpaceObject | null = null
  let live: HTMLElement | null = null, fly: HTMLElement | null = null, near: HTMLElement | null = null, ahead: ReturnType<typeof createAhead> = null
  const rows = (facts: Fact[]) => facts.flatMap((f) => [h('dt', {}, f.label), h('dd', {}, f.value)])

  function show(o: SpaceObject | null, focus = false) {
    shown = o
    root.hidden = !o
    root.replaceChildren()
    ahead = null
    if (!o) return
    const s = opt.story(o.id)
    const parent = o.parentId ? opt.registry.get(o.parentId) : undefined
    const kids = opt.registry.children(o.id).filter((c) => !['satellite', 'asteroid', 'comet'].includes(c.kind))
      .sort((a, b) => b.importance - a.importance || a.name.localeCompare(b.name, 'en', { numeric: true }))
    const status = s?.status ?? o.status
    const own = allFacts(o, opt.registry)
    const facts = s ? mergeFacts(own, s.facts) : own
    const sources = [...(s?.sources ?? []), ...(o.journey ? JOURNEYS[o.id]?.sources ?? [] : []), ...o.sources].filter((a, k, all) => all.findIndex((b) => b.url === a.url) === k)
    const invented = !REAL_SURFACE.has(o.id) && ['moon', 'dwarf', 'asteroid', 'comet'].includes(o.kind)
    fly = h('button', { type: 'button', class: 'fly', onclick: () => opt.go(o.id) }, 'Go there')
    fly.hidden = opt.isHere(o.id) || !opt.canGo(o.id)
    near = CRAFT[o.id] ? h('button', { type: 'button', class: 'quiet', hidden: !opt.canGo(o.id), onclick: () => opt.closeUp(o.id) }, 'See it up close') : null
    live = h('dl', { class: 'facts' }, ...rows(liveFacts(o, opt.registry, opt.now())))
    ahead = createAhead(o, { registry: opt.registry, now: opt.now, setDate: (d, slow) => { opt.setDate(d, slow); tick() } })
    const close = h('button', { type: 'button', class: 'icon close', 'aria-label': 'Close information', onclick: opt.close }, '✕')
    root.append(
      h('header', {},
        h('div', {}, h('p', { class: 'kind' }, KIND_NAMES[o.kind], parent && o.kind !== 'planet' && parent.id !== 'sun' && ' · ', parent && o.kind !== 'planet' && parent.id !== 'sun' && h('button', { type: 'button', class: 'link', onclick: () => opt.go(parent.id) }, parent.name)),
          h('h2', {}, o.name)), close),
      h('div', { class: 'info-body' },
        status && h('p', { class: 'status' }, status),
        h('div', { class: 'actions' }, fly, near, h('button', { type: 'button', class: 'quiet', onclick: () => opt.measure(o.id) }, 'Measure from here')),
        live,
        ahead?.el,
        journeySection(o, opt),
        h('div', { class: 'story' }, ...(s?.paragraphs ?? [summary(o, opt.registry)]).map((p) => h('p', {}, p))),
        facts.length > 0 && h('dl', { class: 'facts' }, ...rows(facts)),
        kids.length > 0 && h('details', { class: 'kids', open: kids.length <= 12 },
          h('summary', {}, o.kind === 'star' ? `Planets and more (${kids.length})` : o.kind === 'galaxy' ? `Inside this galaxy (${kids.length})` : `Moons and more (${kids.length})`),
          h('div', { class: 'chips' }, ...kids.map((c) => h('button', { type: 'button', onclick: () => opt.go(c.id) }, c.name)))),
        (o.accuracyNote || invented || craftNote(o.id)) && h('p', { class: 'note' }, [o.accuracyNote, invented && 'The surface shown is an illustration.', craftNote(o.id)].filter(Boolean).join(' ')),
        h('section', { class: 'sources' }, h('h3', {}, 'Sources'),
          h('ul', {}, ...sources.map((x) => h('li', {}, h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title), h('span', {}, ` read ${niceDate(x.accessed)}`)))))),
    )
    if (focus) close.focus()
  }
  function tick() {
    if (shown && fly) fly.hidden = opt.isHere(shown.id) || !opt.canGo(shown.id)
    if (shown && near) near.hidden = !opt.canGo(shown.id)
    if (shown && live) live.replaceChildren(...rows(liveFacts(shown, opt.registry, opt.now())))
    ahead?.tick()
  }
  return { show, tick, get current() { return shown } }
}

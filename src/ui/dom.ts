type Child = Node | string | null | undefined | false
/** Makes an element. Text is always added as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'class') el.className = String(v)
    else if (v === true) el.setAttribute(k, '')
    else if (v !== false && v !== undefined && v !== null) el.setAttribute(k, String(v))
  }
  for (const c of children) if (c) el.append(c)
  return el
}

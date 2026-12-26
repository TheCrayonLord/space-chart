/** Small CSV reader that understands quoted fields. Returns one object per row. */
export function parseCsv(text: string, sep = ','): Record<string, string>[] {
  const rows: string[][] = [[]]
  let field = '', quoted = false
  for (let k = 0; k < text.length; k++) {
    const c = text[k]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[k + 1] === '"') { field += '"'; k++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === sep) { rows[rows.length - 1].push(field); field = '' }
    else if (c === '\n') { rows[rows.length - 1].push(field); field = ''; rows.push([]) }
    else if (c !== '\r') field += c
  }
  rows[rows.length - 1].push(field)
  const [head, ...body] = rows
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, k) => [h.trim(), r[k] ?? ''])))
}
/** A number, or undefined when the field is empty or broken. */
export const num = (s: string | undefined): number | undefined => {
  if (s === undefined || s.trim() === '') return undefined
  const n = Number(s)
  return Number.isFinite(n) ? n : undefined
}
export const round = (n: number, digits: number) => Number(n.toFixed(digits))

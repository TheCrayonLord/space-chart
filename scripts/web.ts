/** Polite download with retries. */
export async function getText(url: string, tries = 5): Promise<string> {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(90000) })
      if (!r.ok) throw new Error(`${r.status} from ${url.slice(0, 120)}`)
      return await r.text()
    } catch (e) {
      if (n === tries) throw e
      await new Promise((f) => setTimeout(f, 1500 * n))
    }
  }
}

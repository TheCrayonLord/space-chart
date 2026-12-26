export const AU_KM = 149597870.7
export const LY_KM = 9460730472580.8
export const PC_KM = 30856775814913.67
export const C_KM_S = 299792.458

type Unit = 'km' | 'AU' | 'ly'
const unitFor = (km: number): Unit => (km < 0.1 * AU_KM ? 'km' : km < 0.1 * LY_KM ? 'AU' : 'ly')
const UNIT_KM: Record<Unit, number> = { km: 1, AU: AU_KM, ly: LY_KM }

/** A number with sensible precision: 0.42, 5.2, 384,400, 2.5 million. */
export function formatNumber(n: number): string {
  const a = Math.abs(n)
  if (a >= 999.5e6) return trim(n / 1e9) + ' billion'
  if (a >= 999.5e3) return trim(n / 1e6) + ' million'
  if (a >= 100) return Math.round(n).toLocaleString('en-US')
  if (a >= 1) return trim(n)
  return String(Number(n.toPrecision(2)))
}
const trim = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-US') : String(Number(n.toFixed(1))))

export function formatDistance(km: number): string {
  if (!Number.isFinite(km)) return 'Not known'
  const u = unitFor(Math.abs(km))
  return `${formatNumber(km / UNIT_KM[u])} ${u}`
}

export function formatLightTime(km: number): string {
  if (!Number.isFinite(km)) return 'Not known'
  const s = km / C_KM_S
  const steps: [number, string][] = [
    [365.25 * 86400, 'light-year'], [86400, 'light-day'], [3600, 'light-hour'], [60, 'light-minute'], [1, 'light-second'],
  ]
  for (const [size, name] of steps) {
    if (s >= size * 0.9995) {
      const n = formatNumber(s / size)
      return `${n} ${name}${n === '1' ? '' : 's'}`
    }
  }
  return `${formatNumber(s)} light-seconds`
}

/** Largest 1, 2 or 5 × 10ⁿ distance that fits within maxPx. */
export function pickScale(kmPerPixel: number, maxPx: number): { km: number; px: number; label: string } {
  const max = kmPerPixel * maxPx
  const u = UNIT_KM[unitFor(max)]
  const m = (max / u) * (1 + 1e-9)
  const p = Math.floor(Math.log10(m))
  const lead = m / 10 ** p
  const n = Number(`${lead >= 5 ? 5 : lead >= 2 ? 2 : 1}e${p}`)
  const km = n * u
  return { km, px: km / kmPerPixel, label: u === 1 ? (n < 1 ? `${formatNumber(n * 1000)} m` : formatDistance(km)) : `${formatNumber(n)} ${unitFor(max)}` }
}

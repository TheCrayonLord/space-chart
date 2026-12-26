import type { Fact } from './types'
import { LY_KM, formatNumber } from './units'

const AIRLINER_KMH = 900
/** Voyager 1's speed away from the Sun in the JPL data, km/s. */
const VOYAGER_KMS = 16.9

export function formatDuration(hours: number): string {
  const steps: [number, string][] = [[24 * 365.25, 'year'], [24, 'day'], [1, 'hour'], [1 / 60, 'minute']]
  const [size, name] = steps.find(([s]) => hours >= s * (s === 24 ? 2 : 1)) ?? steps[3]
  const n = formatNumber(Number((hours / size).toPrecision(3)))
  return `${n} ${name}${n === '1' ? '' : 's'}`
}
export function travelFacts(km: number): Fact[] {
  if (!(km > 2000)) return []
  const out: Fact[] = []
  if (km < 0.001 * LY_KM) out.push({ label: 'By airliner', value: `${formatDuration(km / AIRLINER_KMH)} non-stop` })
  if (km > 1e7) out.push({ label: "At Voyager 1's speed", value: formatDuration(km / VOYAGER_KMS / 3600) })
  return out
}

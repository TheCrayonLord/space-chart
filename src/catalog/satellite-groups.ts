import type { OmmRecord } from './satellite-math'

export type SatType = 'station' | 'starlink' | 'internet' | 'navigation' | 'weather' | 'science' | 'earth' | 'high' | 'other'
/** View distance is how far back to stand to see all of them around Earth. */
export const SAT_TYPES: { id: SatType; name: string; one: string; color: string; viewKm: number }[] = [
  { id: 'station', name: 'Space stations', one: 'Space station, or something docked to one', color: '#ffffff', viewKm: 30000 },
  { id: 'starlink', name: 'Starlink', one: 'Starlink internet', color: '#6cc4ff', viewKm: 36000 },
  { id: 'internet', name: 'Internet and phone', one: 'Internet, phone or messaging network', color: '#b18cff', viewKm: 36000 },
  { id: 'navigation', name: 'GPS and similar', one: 'Navigation', color: '#7ddc6f', viewKm: 150000 },
  { id: 'weather', name: 'Weather', one: 'Weather', color: '#ff9f4a', viewKm: 190000 },
  { id: 'science', name: 'Science', one: 'Science', color: '#ffe066', viewKm: 60000 },
  { id: 'earth', name: 'Watching Earth', one: 'Watching Earth', color: '#ff7fb0', viewKm: 36000 },
  { id: 'high', name: 'TV, high orbit', one: 'High orbit, often TV or communications', color: '#ff6b5e', viewKm: 190000 },
  { id: 'other', name: 'Everything else', one: 'Not sorted', color: '#a9b4c6', viewKm: 60000 },
]
/** CelesTrak's own lists that make up each type, the most telling first. */
export const GROUP_SOURCES: [SatType, string[]][] = [
  ['station', ['stations']], ['navigation', ['gnss']], ['weather', ['weather', 'goes']], ['science', ['science']], ['earth', ['resource', 'spire']], ['high', ['geo']],
]
export type Groups = Partial<Record<SatType, number[]>>

const NAMES: [SatType, RegExp][] = [
  ['starlink', /^STARLINK/i], ['internet', /^(ONEWEB|KUIPER|LEO-\d|QIANFAN|HULIANWANG|IRIDIUM|GLOBALSTAR|ORBCOMM|GONETS|KINEIS|TIANQI|SPACEMOBILE|RASSVET)/i],
  ['weather', /^(TOMORROW|YUNHAI)/i], ['navigation', /^CENTISPACE/i],
  ['earth', /^(YAOGAN|SUPERVIEW|PIESAT|STRIX|QPS|GRUS|NUSAT|TIANHUI|FLOCK|SKYSAT|LEMUR|ICEYE|CAPELLA|UMBRA|JILIN|GAOFEN|SENTINEL|LANDSAT|WORLDVIEW|PLEIADES|DOVE)/i],
]
export function sorter(groups: Groups): (r: OmmRecord) => SatType {
  const known = new Map<number, SatType>()
  for (const [type] of [...GROUP_SOURCES].reverse()) for (const n of groups[type] ?? []) known.set(n, type)
  return (r) => {
    const listed = known.get(r.NORAD_CAT_ID)
    if (listed && listed !== 'high') return listed
    return NAMES.find(([, x]) => x.test(r.OBJECT_NAME))?.[0] ?? listed ?? 'other'
  }
}

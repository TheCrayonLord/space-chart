import { raDecToEcliptic } from '../core/frames'
import type { Fact, SpaceObject } from '../core/types'
import { LY_KM, formatDistance } from '../core/units'

export interface GalaxyRow { name: string; ra: number; dec: number; mly: number; con?: string; type?: string; messier?: number; common?: string; kly?: number }

export interface BeyondEntry {
  name: string; kind: string; parentId?: string; raDeg: number; decDeg: number; ly: number; distanceNote?: string; status?: string
  paragraphs: string[]; facts: Fact[]; sources: { title: string; url: string; accessed: string }[]
}
/** Width in light-years, from each galaxy's own sourced facts. */
const SPAN: Record<string, number> = {
  'milky-way': 87400, lmc: 32200, smc: 18900, m31: 152000, m33: 61000, m51: 76900, m81: 96000, m82: 40800, m87: 132000, m101: 170000, m104: 100000, 'ngc-604': 1400,
}
const CON: Record<string, string> = Object.fromEntries(('And Andromeda|Ant Antlia|Aps Apus|Aqr Aquarius|Aql Aquila|Ara Ara|Ari Aries|Aur Auriga|Boo Boötes|Cae Caelum|Cam Camelopardalis|Cnc Cancer|CVn Canes Venatici|CMa Canis Major|CMi Canis Minor|Cap Capricornus|Car Carina|Cas Cassiopeia|Cen Centaurus|Cep Cepheus|Cet Cetus|Cha Chamaeleon|Cir Circinus|Col Columba|Com Coma Berenices|CrA Corona Australis|CrB Corona Borealis|Crv Corvus|Crt Crater|Cru Crux|Cyg Cygnus|Del Delphinus|Dor Dorado|Dra Draco|Equ Equuleus|Eri Eridanus|For Fornax|Gem Gemini|Gru Grus|Her Hercules|Hor Horologium|Hya Hydra|Hyi Hydrus|Ind Indus|Lac Lacerta|Leo Leo|LMi Leo Minor|Lep Lepus|Lib Libra|Lup Lupus|Lyn Lynx|Lyr Lyra|Men Mensa|Mic Microscopium|Mon Monoceros|Mus Musca|Nor Norma|Oct Octans|Oph Ophiuchus|Ori Orion|Pav Pavo|Peg Pegasus|Per Perseus|Phe Phoenix|Pic Pictor|Psc Pisces|PsA Piscis Austrinus|Pup Puppis|Pyx Pyxis|Ret Reticulum|Sge Sagitta|Sgr Sagittarius|Sco Scorpius|Scl Sculptor|Sct Scutum|Se1 Serpens|Se2 Serpens|Ser Serpens|Sex Sextans|Tau Taurus|Tel Telescopium|Tri Triangulum|TrA Triangulum Australe|Tuc Tucana|UMa Ursa Major|UMi Ursa Minor|Vel Vela|Vir Virgo|Vol Volans|Vul Vulpecula').split('|').map((s) => [s.slice(0, 3), s.slice(4)]))
export const constellationName = (c: string) => CON[c] ?? c

export function beyondObjects(entries: Record<string, BeyondEntry>): SpaceObject[] {
  return Object.entries(entries).map(([id, b]): SpaceObject => {
    const pos = raDecToEcliptic(b.raDeg, b.decDeg, b.ly * LY_KM)
    const span = SPAN[id]
    return {
      id, name: b.name, kind: b.kind as 'galaxy' | 'extragalactic', parentId: b.parentId, position: () => pos,
      importance: b.kind === 'galaxy' ? 0.85 : 0.6, status: b.status, accuracyNote: b.distanceNote,
      viewKm: span ? (span / 2) * LY_KM : 50 * LY_KM, spanKm: span ? span * LY_KM : undefined,
      color: b.kind === 'galaxy' ? '#cfd8ff' : '#ffc2e2', facts: b.facts, sources: b.sources,
    }
  })
}

export function galaxyObjects(data: { accessed: string; galaxies: GalaxyRow[] }): SpaceObject[] {
  return data.galaxies.map((g): SpaceObject => {
    const pos = raDecToEcliptic(g.ra, g.dec, g.mly * 1e6 * LY_KM)
    const spanKm = g.kly ? g.kly * 1000 * LY_KM : undefined
    return {
      id: `gal-${g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: g.common ? `${g.common} (${g.name})` : g.name,
      aliases: [g.name, ...(g.messier ? [`M${g.messier}`] : [])], kind: 'galaxy', position: () => pos, spanKm,
      importance: g.messier || g.common ? 0.4 : 0.05, viewKm: (spanKm ?? 1e5 * LY_KM) / 2, color: '#b9c6f2',
      accuracyNote: 'Distance is calculated from how much its light is stretched (redshift), so treat it as approximate.',
      get facts(): Fact[] {
        return [
          { label: 'Width', value: spanKm ? `about ${formatDistance(spanKm)}` : 'Not known' },
          ...(g.type ? [{ label: 'Shape type', value: g.type }] : []),
          ...(g.con ? [{ label: 'Constellation', value: constellationName(g.con) }] : []),
        ]
      },
      sources: [{ title: 'OpenNGC galaxy catalogue', url: 'https://github.com/mattiaverga/OpenNGC', accessed: data.accessed }],
    }
  })
}

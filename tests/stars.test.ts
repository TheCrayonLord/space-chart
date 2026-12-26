import { expect, test } from 'vitest'
import { matchHosts, parseExoplanets, parseHyg } from '../scripts/build-stars'

const HYG = `"id","hip","hd","hr","gl","bf","proper","ra","dec","dist","mag","absmag","spect","ci","con"
0,"","","","","","Sol",0,0,0,-26.7,4.85,"G2V",0.656,""
1,"","","","","","Sirius",6.752481,-16.716116,2.6371,-1.44,1.454,"A0m",0.009,"CMa"
2,"","","","","",,1,2,100000,5,1,"K",1,"Psc"
3,"9","","","","",,1,2,300,9.5,1,"K",1,"Psc"
4,"7","","","","",,3,4,20,11,1,"M4V",1.5,"Psc"`
test('keeps bright and nearby stars, drops placeholders', () => {
  const s = parseHyg(HYG)
  expect(s.map((x) => x.name)).toEqual(['Sirius', 'HIP 7'])
  expect(s[0].ra).toBeCloseTo(101.287, 2)
})
const EXO = `pl_name,hostname,pl_rade,pl_bmasse,pl_orbper,pl_orbsmax,pl_orbeccen,pl_eqt,disc_year,discoverymethod,disc_facility,st_teff,st_rad,st_mass,st_spectype,sy_dist,ra,dec,sy_pnum,sy_snum,pl_rade_reflink,pl_bmassprov
"A b","A",1.1,,11.2,0.0485,0.02,234,2016,"Radial Velocity","ESO, Chile",2900,0.14,0.12,"M5.5 V",1.3,217.39,-62.67,2,3,"<a refstr=X>x</a>",Msini
"A c","A",,,365.25,,,,2020,"Transit","K",2900,0.14,1,"M5.5 V",1.3,217.39,-62.67,2,3,,
"B b","B",1,1,1,1,0,,2020,"Transit","K",1,1,1,"",,1,1,1,1,,`
test('planets keep unknowns unknown and need a distance', () => {
  const p = parseExoplanets(EXO)
  expect(p.map((x) => x.name)).toEqual(['A b', 'A c'])
  expect(p[1].radiusEarths).toBeUndefined()
  expect(p[0].facility).toBe('ESO, Chile')
  expect(p[1].orbitAu).toBeCloseTo(1, 3); expect(p[1].orbitCalculated).toBe(true)
  expect(JSON.stringify(p)).not.toMatch(/NaN|null/)
})
test('a star listed in both catalogues becomes one', () => {
  const stars = [{ name: 'Proxima', ra: 217.42, dec: -62.68, pc: 1.29, mag: 11, spect: 'M5', id: 'hyg-9' }]
  expect(matchHosts(parseExoplanets(EXO), stars).get('A')).toBe(stars[0])
})

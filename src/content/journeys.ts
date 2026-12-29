import { jdToDate } from '../core/kepler'
import type { Source, SpaceObject } from '../core/types'

export interface Moment { date: Date; label: string; note?: string; /** Planet it is passing. */ body?: string }
interface Journey { launch?: string; moments: [string, string, string?][]; /** Extra words for each planet visit, in order. */ visits?: string[]; sources: Source[] }
const src = (title: string, url: string): Source => ({ title, url, accessed: '2026-12-29' })
const V = src('Voyager (NASA)', 'https://science.nasa.gov/mission/voyager/')

/** Launches and planet visits come from the flight data itself; these are the other big moments. */
export const JOURNEYS: Record<string, Journey> = {
  'voyager-1': {
    moments: [['1990-02-14', 'Looks back at Earth', 'It takes a family portrait of the planets, with Earth as a pale blue dot, then shuts its cameras down for good.'], ['2012-08-25', 'Enters interstellar space', 'It becomes the first spacecraft to leave the bubble of particles blown out by the Sun.']],
    visits: ['It finds volcanoes erupting on the moon Io.', 'Passing close to the moon Titan throws it up and out of the plane of the planets.'], sources: [V, src('Voyager 1 (Wikipedia)', 'https://en.wikipedia.org/wiki/Voyager_1')],
  },
  'voyager-2': {
    moments: [['2018-11-05', 'Enters interstellar space', 'It follows Voyager 1 out of the Sun’s bubble, in a different direction.']],
    visits: ['Four months after Voyager 1, it gets a second look.', 'Saturn’s gravity bends its path on towards Uranus.', 'It is still the only spacecraft to have visited Uranus.', 'It is still the only spacecraft to have visited Neptune.'], sources: [V, src('Voyager 2 (Wikipedia)', 'https://en.wikipedia.org/wiki/Voyager_2')],
  },
  'pioneer-10': {
    launch: 'It was still 2 March in Florida, where it took off.',
    moments: [['2003-01-23', 'Last signal reaches Earth', 'It was 12 billion km away. It is still coasting outward, silently.']],
    visits: ['It is the first spacecraft ever to reach Jupiter.'], sources: [src('Pioneer 10 (NASA)', 'https://science.nasa.gov/mission/pioneer-10/')],
  },
  'pioneer-11': {
    moments: [['1995-09-30', 'Last contact', 'Its power had faded too far to go on.']],
    visits: ['Jupiter’s gravity swings it right across the solar system.', 'It is the first spacecraft to see Saturn up close.'], sources: [src('Pioneer 11 (NASA)', 'https://science.nasa.gov/mission/pioneer-11/')],
  },
  'new-horizons': {
    moments: [['2019-01-01', 'Passes Arrokoth', 'This small, two-lobed world is the most distant object ever explored up close.']],
    visits: ['A boost from Jupiter shortens the trip to Pluto.', 'It gives us our first close look at Pluto.'], sources: [src('New Horizons (NASA)', 'https://science.nasa.gov/mission/new-horizons/')],
  },
  'parker-solar-probe': {
    moments: [['2021-04-28', 'Touches the Sun', 'It becomes the first spacecraft to fly through the Sun’s outer atmosphere.'], ['2024-12-24', 'Closest ever to the Sun', 'It passes nearer to the Sun than anything people have made.']],
    visits: ['Each pass of Venus slows it a little, so it falls closer to the Sun.'], sources: [src('Parker Solar Probe (Wikipedia)', 'https://en.wikipedia.org/wiki/Parker_Solar_Probe'), src('Parker Solar Probe (NASA)', 'https://science.nasa.gov/mission/parker-solar-probe/')],
  },
  'solar-orbiter': {
    moments: [], visits: ['Passes of Venus tilt its path, so it can look at the Sun’s poles.'], sources: [src('Solar Orbiter (Wikipedia)', 'https://en.wikipedia.org/wiki/Solar_Orbiter')],
  },
  juno: {
    moments: [], visits: ['Earth’s gravity flings it on towards Jupiter.', 'It was still 4 July in the United States. It has looped over Jupiter’s poles ever since. Zoom in to see its long, stretched orbits.'], sources: [src('Juno (NASA)', 'https://science.nasa.gov/mission/juno/')],
  },
  lucy: {
    moments: [['2023-11-01', 'Passes asteroid Dinkinesh', 'It discovers that this small asteroid has a moon.'], ['2025-04-20', 'Passes asteroid Donaldjohanson'], ['2027-08-11', 'Passes asteroid Eurybates', 'This is the first of its main targets, the Trojan asteroids that share Jupiter’s orbit.']],
    sources: [src('Lucy (NASA)', 'https://science.nasa.gov/mission/lucy/'), src('Lucy (Wikipedia)', 'https://en.wikipedia.org/wiki/Lucy_(spacecraft)')],
  },
  psyche: {
    moments: [['2029-02-26', 'Nears asteroid Psyche', 'The planned path ends here. It is due to start work at this metal-rich asteroid in August 2029.']],
    visits: ['Mars gives it a push towards the asteroid belt.'], sources: [src('Psyche (NASA)', 'https://science.nasa.gov/mission/psyche/')],
  },
  'europa-clipper': {
    moments: [['2030-04-11', 'Reaches Jupiter', 'It will fly past the icy moon Europa dozens of times to see if life could survive there.']],
    sources: [src('Europa Clipper (NASA)', 'https://science.nasa.gov/mission/europa-clipper/')],
  },
  juice: {
    moments: [['2031-07-19', 'Reaches Jupiter', 'It will study the icy moons Europa, Callisto and Ganymede.']],
    visits: ['It passes the Moon and then Earth within two days.'], sources: [src('JUICE (Wikipedia)', 'https://en.wikipedia.org/wiki/Jupiter_Icy_Moons_Explorer')],
  },
}

const NAMES: Record<string, string> = { venus: 'Venus', earth: 'Earth', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto' }
/** Launch, planet visits and other big moments, in order. */
export function journeyEvents(o: SpaceObject): Moment[] {
  const j = JOURNEYS[o.id], way = o.journey
  if (!j || !way) return []
  const out: Moment[] = [{ date: jdToDate(way.track.jd[0] + 0.001), label: 'Launch', note: j.launch }]
  way.near.forEach((n, k) => out.push({ date: jdToDate(n.at), body: n.body, note: j.visits?.[k], label: o.id === 'juno' && n.body === 'jupiter' ? 'Arrives at Jupiter' : `Passes ${NAMES[n.body]}` }))
  for (const [d, label, note] of j.moments) out.push({ date: new Date(`${d}T12:00:00Z`), label, note })
  return out.sort((a, b) => +a.date - +b.date)
}

# Space Chart Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public web page showing space at true scale, from the ISS to distant galaxies, with a scale bar, jump list, time controls and a sourced information tab for every object.

**Architecture:** Positions are double-precision kilometres in one Sun-centred frame. Each frame the renderer subtracts the camera position and divides by camera distance, so the graphics card only sees small numbers. Scripts turn public catalogues into static files; the page has no server.

**Tech Stack:** TypeScript, Vite 8, Three.js 0.188, astronomy-engine, satellite.js 7, Vitest 5, Playwright (pre-installed), GitHub Actions and Pages.

**Spec:** `docs/superpowers/specs/2026-12-26-space-chart-design.md`

## Global Constraints

- Frame: Sun-centred, ecliptic J2000, kilometres, `Vec3 = [number, number, number]`. Never store world positions in `Float32Array`; point clouds may, relative to their own origin.
- Constants: 1 AU = 149597870.7 km; 1 ly = 9460730472580.8 km; 1 pc = 30856775814913.67 km; c = 299792.458 km/s; obliquity 23.4392911 degrees.
- True sizes and distances. Unknown values display as "Not known".
- Every object has at least one source with an `https://` URL.
- Dates limited to 1900-01-01 to 2100-12-31 UTC.
- First view under 3 MB transferred; 390 px wide phones supported.
- Vite `base` is `/space-chart/`.
- Scripts write data only after validation, so a failed download keeps the last good file.
- Allowed licences for assets: MIT, BSD, CC0, public domain, CC BY, CC BY-SA. Each is credited on the credits page.

## Review Focus

- Zooming close to a very distant object (a planet 1,000 ly away): the picture must not shake. Test in Task 5.
- Clicking where many satellites overlap: selects the nearest marker to the pointer, notable objects first. Test in Task 6.
- Catalogue rows with missing distance, radius or orbit: skipped or "Not known", never `NaN` at the Sun. Test in Task 9.
- Choosing a date outside a probe's data: the probe hides and its tab says why, with no jump to the origin. Test in Task 3.
- CelesTrak down or returning an error page: the page keeps the saved satellites. Test in Task 4.

## File Structure

```
scripts/        fetch-solar.ts, fetch-satellites.ts, build-stars.ts, build-galaxies.ts, validate.ts
public/data/    generated JSON
public/textures/
src/core/       units.ts, types.ts, frames.ts, kepler.ts, clock.ts, camera.ts
src/catalog/    solar.ts, probes.ts, satellites.ts, satellite.worker.ts, stars.ts, galaxies.ts, registry.ts
src/content/    stories.ts, extragalactic.ts, facts.ts
src/render/     scene.ts, bodies.ts, points.ts, orbits.ts, labels.ts, milkyway.ts
src/ui/         scalebar.ts, jumplist.ts, infotab.ts, timebar.ts, layers.ts, credits.ts
src/main.ts, src/style.css, index.html
tests/          unit tests by the same names; tests/e2e/ for Playwright
```

---

### Task 1: Project setup, units and scale bar maths

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/core/units.ts`; Test `tests/units.test.ts`

**Interfaces:**
- Produces: constants `AU_KM, LY_KM, PC_KM, C_KM_S`; `formatDistance(km: number): string`; `formatLightTime(km: number): string`; `pickScale(kmPerPixel: number, maxPx: number): { km: number; px: number; label: string }`

Units switch from km to AU at 0.1 AU, and AU to ly at 0.1 ly. Scale values are 1, 2 or 5 times a power of ten in the displayed unit, using the largest that fits `maxPx`.

- [ ] **Step 1:** Create the project with scripts `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`), `e2e` (`playwright test`). Use strict TypeScript.
- [ ] **Step 2: Write the failing test**

```ts
expect(formatDistance(408)).toBe('408 km')
expect(formatDistance(384400)).toBe('384,400 km')
expect(formatDistance(5.2 * AU_KM)).toBe('5.2 AU')
expect(formatDistance(4.2 * LY_KM)).toBe('4.2 ly')
expect(formatDistance(2.5e6 * LY_KM)).toBe('2.5 million ly')
expect(formatLightTime(AU_KM)).toBe('8.3 light-minutes')
expect(pickScale(1000, 200)).toEqual({ km: 200000, px: 200, label: '200,000 km' })
expect(pickScale(AU_KM / 100, 180).label).toBe('1 AU')
```

- [ ] **Step 3:** `npx vitest run tests/units.test.ts`, expect FAIL (module missing).
- [ ] **Step 4:** Implement `src/core/units.ts`.
- [ ] **Step 5:** Run again, expect PASS; `npm run build` succeeds.
- [ ] **Step 6:** Commit `add project setup and distance units`.

### Task 2: Object model, frames, planets and orbits

**Files:** Create `src/core/types.ts`, `src/core/frames.ts`, `src/core/kepler.ts`, `src/catalog/solar.ts`, `src/catalog/registry.ts`; Test `tests/kepler.test.ts`, `tests/solar.test.ts`, `tests/registry.test.ts`

**Interfaces:**
- Produces:

```ts
type Kind = 'star'|'planet'|'dwarf'|'moon'|'station'|'satellite'|'probe'|'exoplanet'|'galaxy'|'extragalactic'
interface Source { title: string; url: string; accessed: string }        // accessed: YYYY-MM-DD
interface Fact { label: string; value: string }
interface SpaceObject {
  id: string; name: string; kind: Kind; parentId?: string
  radiusKm?: number; importance: number                                  // 0..1, decides labels
  position(t: Date): Vec3 | null                                         // null = no data at t
  orbitPeriodDays?: number; accuracyNote?: string
  facts: Fact[]; sources: Source[]
}
interface Elements { a: number; e: number; i: number; om: number; w: number; ma: number; epochJd: number; periodDays: number } // km, degrees
equatorialToEcliptic(v: Vec3): Vec3
raDecToEcliptic(raDeg: number, decDeg: number, distKm: number): Vec3
trueAnomaly(e: number, maDeg: number): number                            // degrees
elementsToVec(el: Elements, t: Date): Vec3                               // relative to parent
class Registry { add(o: SpaceObject[]): void; get(id: string): SpaceObject|undefined; children(id: string): SpaceObject[]; search(q: string, limit?: number): SpaceObject[] }
```

IDs are lower-case slugs, such as `earth`, `moon`, `iss`, `voyager-1`. Search ignores case and punctuation, ranking exact, then prefix, then contains, with ties by importance.

- [ ] **Step 1: Write the failing tests.** The Kepler value is the Moon on 2026-12-26 from JPL Horizons.

```ts
expect(trueAnomaly(0.07456450722719127, 24.45374092787445)).toBeCloseTo(28.31440451499163, 6)
expect(trueAnomaly(0.95, 5)).not.toBeNaN()
expect(norm(solar.get('earth')!.position(d('2026-12-26'))!) / AU_KM).toBeCloseTo(0.9835, 2)
// 90 degrees RA, 0 dec lies on the ecliptic tilted by the obliquity
expect(raDecToEcliptic(90, 0, 1)[2]).toBeCloseTo(-0.39777716, 6)
expect(registry.search('mars')[0].id).toBe('mars')
expect(registry.search('')).toEqual([])
```

Also test that Earth to Moon is between 356,000 and 407,000 km on the first of each month of 2026.

- [ ] **Step 2:** Run, expect FAIL.
- [ ] **Step 3:** Implement. Sun, planets, Pluto and the Moon use astronomy-engine, rotated from equatorial to ecliptic. Kepler's equation uses Newton iteration, starting at 180 degrees when e > 0.8.
- [ ] **Step 4:** Run, expect PASS. Commit `add object model and planet positions`.

### Task 3: Moons, dwarf planets and probes from NASA JPL

**Files:** Create `scripts/fetch-solar.ts`, `scripts/validate.ts`, `src/catalog/probes.ts`, `public/data/solar.json`; Modify `src/catalog/solar.ts`; Test `tests/probes.test.ts`, `tests/validate.test.ts`

**Interfaces:**
- Produces: `solar.json` as `{ generated: string; elements: Record<string, Elements>; tracks: Record<string, { jd: number[]; pos: Vec3[]; vel: Vec3[] }> }` with km and km/s, relative to the Sun; `samplePosition(track, t: Date): Vec3 | null`; `assertSolar(data: unknown): void` (throws)

Horizons API is `https://ssd.jpl.nasa.gov/api/horizons.api`. Request one object at a time. Elements use the parent body's centre and the ecliptic plane. Tracks run from one year before to three years after the run date, or to the end of the available data: daily steps for Parker, Solar Orbiter, Webb and Juno, 10-day steps for the rest. The current Voyager 1 command id is `-31`; confirm every other id from the name in its reply header.

- [ ] **Step 1: Write the failing tests:** `samplePosition` returns the exact sample at a sample time; is within 1 km halfway along a straight constant-velocity track; returns `null` one day before the start and after the end. `assertSolar` throws when a listed moon is missing or any number is not finite.
- [ ] **Step 2:** Run, expect FAIL.
- [ ] **Step 3:** Implement with cubic Hermite interpolation. Moons add their parent's position and carry the note "Position is approximate away from {generated date}."
- [ ] **Step 4:** Run the script, then add a test that Voyager 1 on 2026-12-26 is 172.76 AU from the Sun, to 2 decimals.
- [ ] **Step 5:** Run all tests, expect PASS. Commit `add moons, dwarf planets and probes`.

### Task 4: Satellites

**Files:** Create `scripts/fetch-satellites.ts`, `src/catalog/satellites.ts`, `src/catalog/satellite.worker.ts`, `public/data/satellites.json`; Test `tests/satellites.test.ts`

**Interfaces:**
- Produces: `loadSatellites(now: Date, fetchFn?: typeof fetch): Promise<SatelliteSet>`; `SatelliteSet { epoch: Date; records: OmmRecord[]; origin: 'saved'|'live' }`; `satellitePosition(rec: OmmRecord, t: Date): Vec3 | null` relative to Earth; worker message `{ t: number }` answered by `{ t: number; positions: Float32Array }`, with `NaN` for hidden entries

Source is `https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json`. Use the JSON records, not two-line text, because catalogue numbers now exceed five digits. Keep only fields satellite.js needs, plus name and ids. ISS is catalogue number 25544, Tiangong 48274, Hubble 20580.

- [ ] **Step 1: Write the failing tests:** ISS altitude is 350 to 460 km at its record's epoch; position is `null` when the date is more than 7 days from the epoch; saved data 2 days old makes no live request; 4 days old makes one; a live reply with status 500, or an HTML body with status 200, returns the saved set with `origin: 'saved'`; a second load within 6 hours reuses the cached live reply.
- [ ] **Step 2:** Run, expect FAIL.
- [ ] **Step 3:** Implement. The worker computes all positions once per second and the page moves points smoothly between results. At speeds above 60x, compute as often as the worker finishes. The script refuses to write fewer than 10,000 records.
- [ ] **Step 4:** Run the script and tests, expect PASS. Commit `add satellites`.

### Task 5: Camera and rendering across all scales

**Files:** Create `src/core/camera.ts`, `src/render/scene.ts`, `src/render/bodies.ts`, `src/render/points.ts`, `src/render/orbits.ts`, `src/main.ts`, `src/style.css`; Test `tests/camera.test.ts`, `tests/e2e/view.spec.ts`

**Interfaces:**
- Produces:

```ts
interface View { focus: Vec3; distanceKm: number; yaw: number; pitch: number }
cameraPosition(v: View): Vec3
toRender(p: Vec3, v: View): Vec3                       // (p - camera) / distanceKm
kmPerPixel(v: View, fovDeg: number, heightPx: number): number
zoom(v: View, factor: number, minKm: number): View     // max 1e24 km
flight(from: View, to: View): (s: number) => View      // s from 0 to 1
```

- [ ] **Step 1: Write the failing tests:** at a focus 1,000 ly away with distance 20,000 km, a point 6,000 km from focus renders within 0.001 of its offset from the rendered focus; `flight(a,b)(0)` equals `a` and `(1)` equals `b`; mid-flight distance is at least half the separation; every step of a flight from the ISS to M87* is finite; zoom never passes 1.2 body radii or 1e24 km.
- [ ] **Step 2:** Run, expect FAIL.
- [ ] **Step 3:** Implement. Compute position differences component by component in this order to limit rounding: `(p - focus) - (camera - focus)`; keep the offset from focus separately for the focused object's children. Flights move distance on a log scale: out to cover both ends, across, then in, taking 1.5 to 4 seconds. Use Three.js's logarithmic depth buffer. The focus follows its moving object.
- [ ] **Step 4:** Draw spheres at true radius, orbit lines from sampled positions (256 points), and point clouds with their own origin.
- [ ] **Step 5:** Playwright: the page loads with no console errors, the canvas is not blank, and scrolling changes the view. Expect PASS. Commit `add 3D view`.

### Task 6: Labels, selection, jump list, scale bar and layers

**Files:** Create `src/render/labels.ts`, `src/ui/scalebar.ts`, `src/ui/jumplist.ts`, `src/ui/layers.ts`; Test `tests/labels.test.ts`, `tests/e2e/navigate.spec.ts`

**Interfaces:**
- Consumes: `Registry`, `flight`, `pickScale`, `kmPerPixel`
- Produces: `placeLabels(items: { id: string; x: number; y: number; w: number; importance: number }[]): Set<string>`; `pick(items: { id: string; x: number; y: number; importance: number }[], x: number, y: number, radiusPx: number): string | null`; `goTo(id: string): void`; `onSelect(cb: (id: string) => void): void`

- [ ] **Step 1: Write the failing tests:** two overlapping labels keep the more important; `pick` prefers importance above 0.5 within the radius, then the nearest, and returns `null` when nothing is within it.
- [ ] **Step 2:** Run, expect FAIL. Implement. Pick radius is 12 px for a mouse and 24 px for touch.
- [ ] **Step 3:** Build the panel and layer switches from the spec. Large groups show search results only, never 17,000 rows. Arrow keys and Enter work in the list; reduced motion cuts instead of flying. Update the address to `#<id>` so a link opens at an object; an unknown id falls back to the Sun.
- [ ] **Step 4:** Playwright at 1280x800 and 390x844: choosing Jupiter centres it; searching "iss" and pressing Enter reaches the ISS; the scale bar shows km near Earth and "ly" after zooming far out; no horizontal scrolling. Expect PASS. Commit `add navigation and scale bar`.

### Task 7: Time controls

**Files:** Create `src/core/clock.ts`, `src/ui/timebar.ts`; Test `tests/clock.test.ts`, `tests/e2e/time.spec.ts`

**Interfaces:**
- Produces: `class Clock { now(): Date; setRate(r: number): void; setDate(d: Date): void; pause(): void; resume(): void; reset(): void }`, constructed with `(wallClock: () => number)`

Rates are 1, 60, 3,600, 86,400 and 604,800, forwards and backwards.

- [ ] **Step 1: Write the failing tests:** at rate 60, one real second advances one minute; pausing holds the time; changing rate does not jump; dates clamp to 1900 and 2100; an invalid date is ignored; `reset` returns to the real time at rate 1.
- [ ] **Step 2:** Run, expect FAIL. Implement, with buttons, date picker and "Now".
- [ ] **Step 3:** Playwright: choosing a date a year away hides satellites and shows "Satellites are hidden: tracking data only covers about a week either side of {date}." "Now" brings them back. Expect PASS. Commit `add time controls`.

### Task 8: Information tab

**Files:** Create `src/ui/infotab.ts`, `src/content/facts.ts`; Test `tests/facts.test.ts`, `tests/e2e/info.spec.ts`

**Interfaces:**
- Consumes: `SpaceObject`, `onSelect`, `goTo`
- Produces: `liveFacts(o: SpaceObject, r: Registry, t: Date): Fact[]` (distance from Earth, light travel time, and altitude for Earth satellites); `summary(o: SpaceObject): string`; `interface Story { paragraphs: string[]; sources: Source[]; status?: string }`; `getStory(id: string): Story | undefined`

- [ ] **Step 1: Write the failing tests:** the Moon's live facts include its distance from Earth; a missing radius shows "Not known"; `summary` for a satellite names its launch year from its international id; no fact contains `NaN` or `undefined`; an object with no position at `t` says "No position data for this date".
- [ ] **Step 2:** Run, expect FAIL. Implement. All text is inserted as text, never HTML. Source links open in a new tab with `rel="noopener"`.
- [ ] **Step 3:** Playwright: clicking the Earth marker opens its tab with a working source link; Escape closes it and returns keyboard focus; on a phone it is a bottom sheet that leaves the object visible. Expect PASS. Commit `add information tab`.

### Task 9: Stars, their planets and galaxies

**Files:** Create `scripts/build-stars.ts`, `scripts/build-galaxies.ts`, `src/catalog/stars.ts`, `src/catalog/galaxies.ts`, `src/content/extragalactic.ts`, `src/render/milkyway.ts`, `public/data/stars.json`, `public/data/exoplanets.json`, `public/data/galaxies.json`; Test `tests/stars.test.ts`, `tests/galaxies.test.ts`

**Interfaces:**
- Produces: `parseHyg(csv: string)`, `parseExoplanets(xml: string)`, `parseGalaxies(csv: string, measured: Record<string, { ly: number; source: Source }>)`, each returning plain records; `comovingKm(z: number): number`; `extragalactic: SpaceObject[]`

Inputs, saved in the ignored folder `.cache/`:
- `https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv` (confirm its licence before use)
- `https://raw.githubusercontent.com/OpenExoplanetCatalogue/oec_gzip/master/systems.xml.gz`
- `https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/NGC.csv` (semicolon-separated; keep type `G`)

- [ ] **Step 1: Write the failing tests:** `comovingKm(0)` is 0 and `comovingKm(0.01) / LY_KM` is between 143 and 145 million; HYG's placeholder distance of 100,000 parsecs or more is dropped; a planet system without a distance is dropped; a planet without a radius keeps `radiusKm` undefined; a galaxy with negative or tiny redshift and no measured distance is dropped; Andromeda (NGC0224) uses its measured distance; every output number is finite; `m51-uls-1b` has status "Unconfirmed candidate".
- [ ] **Step 2:** Run, expect FAIL. Implement. Comoving distance uses Simpson integration with the spec's constants. Planets with unknown tilt lie in the ecliptic plane and carry the note from the spec.
- [ ] **Step 3:** Add measured distances for at least the Large and Small Magellanic Clouds, Andromeda, Triangulum, M51, M81, M82, M87, M101 and M104, plus the extragalactic objects in the spec. Read a source page for each; leave out any that cannot be sourced.
- [ ] **Step 4:** Draw point clouds, plus a Milky Way spiral labelled "Milky Way (illustration)" that fades in beyond 1,000 ly. Load these files after the first view.
- [ ] **Step 5:** Run all tests; Playwright flies from the ISS to M87* and back without errors. Expect PASS. Commit `add stars, their planets and galaxies`.

### Task 10: Realistic look

**Files:** Create `public/textures/*`, `src/ui/credits.ts`; Modify `src/render/bodies.ts`, `src/render/scene.ts`; Test `tests/e2e/look.spec.ts`

Earth and Moon images are in the Three.js repository (`examples/textures/planets/`); confirm their origin and licence. Preferred source for the rest is Solar System Scope (`www.solarsystemscope.com`, CC BY 4.0), which this environment has not been set up to allow; ask for access through the environment card when starting this task. If unavailable, use NASA or USGS public-domain maps, or generated surfaces labelled as illustrations. Do not take images from unrelated projects.

- [ ] **Step 1:** Add surfaces at 2048 px or less, loaded when a body fills over 20 px; sunlight from the Sun's direction with faint fill light; Saturn's and Uranus's rings; a glow around the Sun; correct axial tilt and rotation from astronomy-engine where it supports the body.
- [ ] **Step 2:** Add the credits page with every data set, image and licence.
- [ ] **Step 3:** Playwright: a missing image leaves a plain coloured sphere and no crash; the first view transfers under 3 MB. Take screenshots of Earth, Saturn, the ISS, the whole solar system and the galaxy view, and look at each one. Expect PASS. Commit `add realistic surfaces and credits`.

### Task 11: Stories

**Files:** Create `src/content/stories.ts`; Test `tests/stories.test.ts`

- [ ] **Step 1: Write the failing test:** every Sun, planet, dwarf planet, moon, station, probe and extragalactic object, plus Hubble and the galaxies named in Task 9, has a story of 2 to 4 paragraphs, each paragraph 20 to 90 words, with at least one `https://` source and an `accessed` date. No two objects share a paragraph.
- [ ] **Step 2:** Run, expect FAIL.
- [ ] **Step 3:** Write the stories in plain language. Read each cited page first, NASA or ESA by preference; put in only what it says. Work in batches: Sun and planets, moons, spacecraft, beyond the solar system. Commit after each.
- [ ] **Step 4:** Re-check every number in the stories against its cited page and against the tab's own facts. Run, expect PASS.

### Task 12: Publish and keep current

**Files:** Create `.github/workflows/site.yml`; Modify `README.md`; Test `tests/e2e/smoke.spec.ts`

- [ ] **Step 1:** The workflow runs on pushes to `main`, by hand, and daily at 05:17 UTC. It refreshes satellite and solar data (a failure keeps the committed files), runs unit tests and build, then deploys to Pages. Permissions: `contents: read`, `pages: write`, `id-token: write`. It never commits to the repository.
- [ ] **Step 2:** Write the README: what it is, how to run it, where data comes from.
- [ ] **Step 3:** Run every test and measure frame rate with satellites shown. Report the numbers honestly; the container has no graphics card, so real-device speed must be checked by the person.
- [ ] **Step 4:** Commit `add publishing`. Going live needs the person to merge to `main` and set Pages to "GitHub Actions" in the repository settings.

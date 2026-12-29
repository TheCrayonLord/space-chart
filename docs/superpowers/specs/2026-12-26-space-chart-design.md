# Space Chart: Design

## Intent

An interactive 3D map of space for exploring and feeling true scale: planets, moons, spacecraft, other stars' planets, and objects in other galaxies. You can zoom from the ISS to the far universe, always see a unit of measurement, jump to anything, and read about whatever you click, with its source.

## What the person decided

- Celestial bodies, moons, and human-made objects (ISS, satellites, probes) are all listed.
- Zooming out shows how far apart things are; a scale bar sits at the bottom.
- A jump list goes quickly to a chosen planet or object.
- Objects in other galaxies are part of this version.
- Every clickable object has an information tab: key facts plus a short story, with its source.
- Realistic look with labels, markers and orbit lines on top.
- Opens at the current moment, with pause, speed and date controls.
- A public website that works on computer and phone.
- True sizes and distances; no debris or dead satellites at first.

## What you see

- **Main view:** drag rotates, scroll or pinch zooms, click or tap selects. Every notable object keeps a labelled marker of constant screen size, so true-scale specks are never lost. Overlapping labels hide the less important one.
- **Left panel:** search box and collapsible groups: Solar system (moons under their planet), Spacecraft, Satellites, Stars and their planets, Galaxies and what's in them. On a phone it opens from a button.
- **Bottom:** scale bar with a round number (1, 2 or 5 times a power of ten) in km, AU or light-years, plus how long light takes to cross it. Time controls sit beside it.
- **Information tab:** opens on the right (bottom sheet on a phone). It has name, type, facts, story, any accuracy note, and a Sources list of links with the date each was read.
- **Layer switches:** satellites, orbits, labels, stars, galaxies.

## What is included

| Group | Objects | Source |
|---|---|---|
| Sun, 8 planets, Pluto, the Moon | all | astronomy-engine calculations |
| Dwarf planets | Ceres, Eris, Haumea, Makemake | JPL Horizons |
| Other major moons | Phobos, Deimos, Io, Europa, Ganymede, Callisto, Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Iapetus, Miranda, Ariel, Umbriel, Titania, Oberon, Triton, Charon | JPL Horizons |
| Active satellites and stations | about 17,000, including ISS, Tiangong, Hubble | CelesTrak |
| Probes | Voyager 1 and 2, Pioneer 10 and 11, New Horizons, Parker Solar Probe, Solar Orbiter, Webb, Juno, Lucy, Psyche, Europa Clipper, JUICE | JPL Horizons |
| Stars | naked-eye stars (magnitude 6.5 or brighter) and all within 25 parsecs | HYG v4.1 |
| Planets of other stars | about 6,460 | NASA Exoplanet Archive |
| Galaxies | those with a usable distance | OpenNGC (CC BY-SA 4.0) |
| Objects in other galaxies | R136a1, WOH G64, S Doradus and SN 1987A (Large Magellanic Cloud); M31* and Hubble's V1 (Andromeda); NGC 604 and M33 X-7 (Triangulum); M87*; M51-ULS-1b (planet candidate); 3C 273; TON 618; Icarus; Earendel | hand-written, individually sourced |

## Honesty rules

- No planet in another galaxy is confirmed. M51-ULS-1b is labelled "Unconfirmed candidate".
- Unknown values read "Not known". They are never guessed.
- Orbits of other stars' planets have a real size where known, but their tilt is assumed; the tab says so.
- The Milky Way picture is an illustration, and labelled as one.
- Moon positions away from the saved date are approximate; the tab says so.
- Satellites hide when the chosen date is more than 7 days from their tracking data, with a short message saying why.
- Galaxy distances for redshift above 0.003 are comoving distances from redshift (flat universe, H0 = 67.7 km/s/Mpc, matter 0.31). Nearer galaxies need an individually sourced distance or are left out.

## Information tabs

- About 75 notable objects get a hand-written story of 2 to 4 short paragraphs: every solar-system body, station, probe, and extragalactic object above, Hubble, and the main nearby galaxies.
- Every story fact must appear on a page that was actually read and is linked in that tab.
- All other objects get facts from their catalogue, one generated sentence, and a link to that catalogue.

## Keeping it current

A daily GitHub job downloads fresh satellite and moon data and republishes the site. If a download fails, the last good data stays. GitHub can pause scheduled jobs on quiet projects, so if saved satellite data is over 3 days old the page fetches from CelesTrak itself, at most once every 6 hours. NASA JPL does not send the header browsers need, so its data is always saved ahead of time.

## Approaches

1. **Three.js custom scene (picked):** one continuous zoom across every scale, true 3D orbits, no server. We must handle huge numbers carefully.
2. **Flat 2D map:** simpler, but loses tilted orbits and satellite shells.
3. **CesiumJS:** strong around Earth, weak for the solar system and beyond.

## Constraints

- Static site, no server, no accounts, no tracking.
- Works in current Chrome, Safari, Firefox and Edge, on a 390 px wide phone upward.
- Target 60 fps on a laptop and 30 fps on a recent phone with satellites shown.
- First view downloads under 3 MB; star, satellite and galaxy data load afterwards.
- Dates limited to 1900 to 2100.
- Usable by keyboard; honours the reduced-motion setting by cutting instead of flying.

## Not in this version

Debris and dead satellites, rovers and landers on surfaces, asteroids too faint for the brightness cut, spacecraft 3D models, sky view from the ground, accounts or saved places.

## Failure would be

Losing your place in empty space, not knowing what you're looking at, or presenting a guess as a fact.

## Left to the builder

Visual styling details, marker icons, wording of short interface messages.

## Changes made while building

- Scope grew at the user's request: all planetary moons with a published orbit, about 5,500 asteroids, comets and interstellar visitors, planets of other stars, and three unconfirmed exomoon candidates, labelled as such.
- Five improvements were added at the end: a ruler, a guided tour, a living Earth (clouds, city lights, air), spiral shapes for well-known galaxies (illustrations), and travel times.
- Left out for lack of a usable orbit: Saturn's S/2009 S 1, Haumea's Hi'iaka and Namaka, and Makemake's MK 2.
- Satellites are hidden at one hour a second and faster, and more than seven days from their tracking data.

## Added 29 December 2026: sky, spacecraft, routes, filters

- **Tonight's sky** always uses the real present, not the chart's clock. Night means the Sun is more than 6° below the horizon. Satellites are listed only when lit by the Sun in a dark sky.
- **Satellite types** come from CelesTrak's lists, saved with the daily data; names sort the big networks. If a list cannot be fetched, the earlier one is kept.
- **Spacecraft** are drawn at real size and fetched only when close. Shapes not from NASA, and the direction every craft faces, are labelled as illustration or guess.
- **Routes** are JPL Horizons data thinned to a set error. Our planets come from a simpler formula and can be thousands of km from JPL's, so near a planet the craft's place *relative to that planet* is kept exact and eased in and out. Close to a planet a second, planet-centred line replaces the Sun-centred one, which is too coarse for the graphics card there.
- **Replay** drives the clock itself and puts it back afterwards. With reduced motion it only steps between moments.

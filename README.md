# Space Chart

An interactive 3D map of space at true scale, from the International Space Station to the farthest galaxies we know.

- Drag to turn, scroll or pinch to zoom, click anything to read about it.
- The bar at the bottom always shows the scale, in kilometres, AU (Earth to Sun distances) or light-years.
- Jump to any object from the list or the search box, measure between two things, or take the tour.
- Time runs at 2 minutes a second so you can see things move. Slow it to real time, speed it up, pause, or pick a date.
- Planets, dwarf planets and the Moon have a "Looking ahead" section: coming dates to jump to, and which side faces the Sun. Satellites show what they are over and when they next pass over your location, which never leaves your device.
- "Tonight's sky" shows the Moon, planets and bright satellites you can see from your location, with a map of the sky.
- "Satellites by type" shows or hides Starlink, navigation, weather and other satellites, each in its own colour.
- "See it up close" flies up to a spacecraft at its real size. "Replay the trip" plays a probe's route from launch.

## What is on it

The Sun, planets, dwarf planets and their known moons; thousands of asteroids and comets; every active satellite CelesTrak tracks; stations, telescopes and probes; stars and the known planets around them; and galaxies, with a few objects inside them. Every information tab lists its sources.

## Run it

```bash
npm install
npm run dev      # open the address it prints
npm test         # calculations and data
npm run e2e      # browser tests
npm run build    # makes the website in dist/
```

## Data

Saved in `public/data`. The website job refreshes the first two every day; run the others when you want newer catalogues.

| Command | Updates |
|---|---|
| `npx tsx scripts/fetch-satellites.ts` | Satellites (CelesTrak) |
| `npx tsx scripts/fetch-solar.ts` | Main moons, dwarf planets, probes (NASA JPL) |
| `npx tsx scripts/fetch-missions.ts` | Whole routes of 12 probes, past and planned (NASA JPL, a few minutes; run about once a year) |
| `npx tsx scripts/fetch-moons.ts` | All other moons (NASA JPL, about 2 minutes) |
| `npx tsx scripts/fetch-smallbodies.ts` | Asteroids and comets (NASA JPL) |
| `npx tsx scripts/build-stars.ts` | Stars (HYG, CC BY-SA 4.0) and their planets (NASA Exoplanet Archive) |
| `npx tsx scripts/build-galaxies.ts` | Galaxies (OpenNGC, CC BY-SA 4.0) |

The 3D spacecraft in `public/models` are from NASA 3D Resources, shrunk with glTF Transform. The Space Station's stray parts were removed and colours added. Craft without a NASA model are simple shapes built in `src/render/craft.ts`.

Planet pictures are from Solar System Scope (CC BY 4.0). Full credits are under "About and credits" on the chart. The written stories are in `src/content/stories`.

## Publish it

`.github/workflows/site.yml` publishes to GitHub Pages whenever `main` changes, and daily. Turn it on once under Settings, Pages, Source: GitHub Actions.

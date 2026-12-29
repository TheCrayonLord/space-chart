import { h } from './dom'

const CREDITS: [string, string, string, string][] = [
  ['Planet and Sun pictures', 'Solar System Scope, made smaller for the web', 'CC BY 4.0', 'https://www.solarsystemscope.com/textures/'],
  ['Moons, spacecraft, asteroids and comets', 'NASA JPL Solar System Dynamics', 'Public data', 'https://ssd.jpl.nasa.gov/'],
  ['3D spacecraft', 'NASA 3D Resources, made smaller for the web. The Space Station’s colours were added', 'Free to use', 'https://github.com/nasa/NASA-3D-Resources'],
  ['Satellites', 'CelesTrak', 'Public data', 'https://celestrak.org/'],
  ['Planets of other stars', 'NASA Exoplanet Archive, operated by Caltech under contract with NASA', 'Public data', 'https://exoplanetarchive.ipac.caltech.edu/'],
  ['Stars', 'HYG database by David Nash, shortened', 'CC BY-SA 4.0', 'https://github.com/astronexus/HYG-Database'],
  ['Galaxies', 'OpenNGC by Mattia Verga, shortened, with distances added', 'CC BY-SA 4.0', 'https://github.com/mattiaverga/OpenNGC'],
  ['Planet positions', 'Astronomy Engine by Don Cross', 'MIT', 'https://github.com/cosinekitty/astronomy'],
  ['Satellite paths', 'satellite.js', 'MIT', 'https://github.com/shashwatak/satellite-js'],
  ['3D drawing', 'Three.js', 'MIT', 'https://threejs.org/'],
]
export function fillCredits(dialog: HTMLDialogElement) {
  dialog.replaceChildren(
    h('h2', {}, 'About this chart'),
    h('p', {}, 'Sizes and distances are true to scale. Rings, dots and glows are markers, so you can find things too small to see. The Milky Way, glowing galaxies and the surfaces of worlds without pictures are illustrations.'),
    h('p', {}, 'More than a million asteroids are known. This chart shows several thousand of the brightest, plus comets that return within 200 years. A few tiny moons are left out because no orbit we could use is published: one of Saturn, two of Haumea and one of Makemake.'),
    h('h3', {}, 'Where everything comes from'),
    h('ul', { class: 'credits' }, ...CREDITS.map(([what, who, lic, url]) => h('li', {}, h('strong', {}, what), h('br'), h('a', { href: url, target: '_blank', rel: 'noopener' }, who), ` · ${lic}`))),
    h('button', { type: 'button', class: 'fly', onclick: () => dialog.close() }, 'Close'))
}

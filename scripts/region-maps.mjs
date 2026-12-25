// The region-picker's built-in maps (presets/region-picker/*.svg), drawn from
// Natural Earth's country borders, which are public domain
// (naturalearthdata.com). Kept here so anyone can check or regenerate them.
//
//   node scripts/region-maps.mjs
//     Downloads Natural Earth's countries (1:50m, at a fixed commit), draws
//     each map and writes it to presets/region-picker/, plus the Europe map
//     again as the exercise kinds' example (src/assets/).
//
//   node scripts/region-maps.mjs <ne_50m_admin_0_countries.geojson>
//     The same from a file already downloaded.
//
// What the region picker needs from a map (see region-picker-canvas.tsx): a
// click picks the nearest element with an `id`, so every country is one
// element with an id (a <g> holding all its pieces), and nothing else has
// one: not the sea, not the <svg>. Countries too small to click (Monaco, San
// Marino, small islands) get a circle around them inside the same <g>.
// Colors sit on the outer <g> and are inherited, so the picker's highlight,
// set on a country's <g>, colors all of it.
//
// Plain Node, no dependencies: an equal-area projection centred on each
// region, clipped to the map's frame, and simplified to keep the files small.

import fs from 'node:fs'
import path from 'node:path'

const NATURAL_EARTH_COMMIT = 'ca96624a56bd078437bca8184e78163e5039ad19'
const NATURAL_EARTH_URL = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_COMMIT}/geojson/ne_50m_admin_0_countries.geojson`
const REPO = path.resolve(import.meta.dirname, '..')

const WIDTH = 1000
// Simplification tolerance, in the map's own units (WIDTH wide).
const TOLERANCE = 0.35
// A country whose drawn size is under this (in map units) gets a circle.
const SMALL = 7
const SMALL_RADIUS = 5

const COLORS = { land: '#f4f1ea', sea: '#d4ebef', border: '#8b8780' }

// Natural Earth draws some places apart that most school maps show as one
// country. The key is merged into the value (ADM0_A3 codes).
const MERGE = {
  // Somaliland: drawn as part of Somalia, as the UN recognises it.
  SOL: 'SOM',
  // Northern Cyprus: part of Cyprus, as the UN recognises it.
  CYN: 'CYP',
  // Kosovo: part of Serbia, as the previous built-in map drew it.
  KOS: 'SRB',
  // Baikonur, leased by Russia: part of Kazakhstan.
  KAB: 'KAZ',
  // Crown dependencies and autonomous islands, with their country.
  GGY: 'GBR',
  JEY: 'GBR',
  IMN: 'GBR',
  ALD: 'FIN',
  FRO: 'DNK',
}

const MAPS = [
  {
    // Iceland to the Caspian, the North Cape to the Mediterranean's shores.
    file: 'europe.svg',
    centre: { lon: 18, lat: 52 },
    // Places that must fit, [lon, lat]: Iceland, Portugal, Gibraltar,
    // Cyprus, the Caspian, the North Cape, Russia's north-west.
    fit: [[-24.5, 66.5], [-10, 38], [-6, 34.5], [35, 33.5], [52, 41], [27, 71.5], [50, 68]],
    example: 'src/assets/region-picker-example-europe.svg',
  },
  {
    file: 'africa.svg',
    centre: { lon: 18, lat: 2 },
    // Cape Verde, Tunisia's tip, Suez, the Horn, Mauritius, the Cape.
    fit: [[-25.5, 17], [-17.5, 14.7], [11, 37.5], [33, 31.5], [51.5, 12], [58, -20.5], [18.5, -35]],
    // Islands Natural Earth files under the open ocean, not Africa.
    alsoKeep: ['MUS', 'SYC'],
  },
]

// Lambert azimuthal equal-area, centred on (lon0, lat0); x east, y north.
function projector({ lon, lat }) {
  const rad = Math.PI / 180
  const lon0 = lon * rad
  const lat0 = lat * rad

  return ([lonDeg, latDeg]) => {
    const l = lonDeg * rad - lon0
    const p = latDeg * rad
    const k = Math.sqrt(2 / (1 + Math.sin(lat0) * Math.sin(p) + Math.cos(lat0) * Math.cos(p) * Math.cos(l)))
    return [k * Math.cos(p) * Math.sin(l), k * (Math.cos(lat0) * Math.sin(p) - Math.sin(lat0) * Math.cos(p) * Math.cos(l))]
  }
}

// The cosine of the angle, seen from the earth's centre, between the map's
// centre and a point: 1 at the centre, -1 on the opposite side of the globe.
function angularCos({ lon, lat }, [pointLon, pointLat]) {
  const rad = Math.PI / 180
  return (
    Math.sin(lat * rad) * Math.sin(pointLat * rad) +
    Math.cos(lat * rad) * Math.cos(pointLat * rad) * Math.cos((pointLon - lon) * rad)
  )
}

// The rectangle around the places that must fit, with a margin.
function frameBounds(project, fit) {
  const points = fit.map(project)
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const margin = 0.03 * (Math.max(...xs) - Math.min(...xs))
  return {
    minX: Math.min(...xs) - margin,
    maxX: Math.max(...xs) + margin,
    minY: Math.min(...ys) - margin,
    maxY: Math.max(...ys) + margin,
  }
}

// Sutherland–Hodgman: a ring clipped to the rectangle [0, w] × [0, h].
function clipRing(ring, w, h) {
  const edges = [
    [(p) => p[0] >= 0, (a, b) => at(a, b, (0 - a[0]) / (b[0] - a[0]))],
    [(p) => p[0] <= w, (a, b) => at(a, b, (w - a[0]) / (b[0] - a[0]))],
    [(p) => p[1] >= 0, (a, b) => at(a, b, (0 - a[1]) / (b[1] - a[1]))],
    [(p) => p[1] <= h, (a, b) => at(a, b, (h - a[1]) / (b[1] - a[1]))],
  ]
  let output = ring

  for (const [inside, cross] of edges) {
    const input = output
    output = []
    for (let index = 0; index < input.length; index += 1) {
      const current = input[index]
      const previous = input[(index + input.length - 1) % input.length]
      if (inside(current)) {
        if (!inside(previous)) output.push(cross(previous, current))
        output.push(current)
      } else if (inside(previous)) {
        output.push(cross(previous, current))
      }
    }
    if (output.length === 0) break
  }

  return output
}

function at(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

// Douglas–Peucker on a closed ring.
function simplifyRing(ring, tolerance) {
  if (ring.length <= 4) return ring
  const keep = new Uint8Array(ring.length)
  keep[0] = 1
  keep[ring.length - 1] = 1
  const stack = [[0, ring.length - 1]]

  while (stack.length > 0) {
    const [first, last] = stack.pop()
    let farthest = -1
    let distance = tolerance
    for (let index = first + 1; index < last; index += 1) {
      const d = pointToSegment(ring[index], ring[first], ring[last])
      if (d > distance) {
        distance = d
        farthest = index
      }
    }
    if (farthest !== -1) {
      keep[farthest] = 1
      stack.push([first, farthest], [farthest, last])
    }
  }

  return ring.filter((_, index) => keep[index])
}

function pointToSegment(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

// "São Tomé and Príncipe" → "Sao-Tome-and-Principe"
function idFor(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const round = (value) => Math.round(value * 10) / 10

function drawMap(features, map) {
  const project = projector(map.centre)
  const bounds = frameBounds(project, map.fit)
  const scale = WIDTH / (bounds.maxX - bounds.minX)
  const height = Math.round((bounds.maxY - bounds.minY) * scale)
  // Into map units, y down.
  const toMap = (point) => {
    const [x, y] = project(point)
    return [(x - bounds.minX) * scale, (bounds.maxY - y) * scale]
  }
  const keep = new Set(map.alsoKeep ?? [])
  const countries = new Map()

  for (const feature of features) {
    const properties = feature.properties
    const code = MERGE[properties.ADM0_A3] ?? properties.ADM0_A3
    const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
    const rings = []

    for (const polygon of polygons) {
      for (const ring of polygon) {
        // Skip what's near the far side of the globe, where the projection
        // blows up; everything else outside the frame is clipped away.
        if (ring.some((point) => angularCos(map.centre, point) < -0.8)) continue
        const clipped = clipRing(ring.map(toMap), WIDTH, height)
        if (clipped.length >= 3) rings.push(simplifyRing([...clipped, clipped[0]], TOLERANCE))
      }
    }

    if (rings.length === 0 && !keep.has(code)) continue
    const label = toMap([properties.LABEL_X, properties.LABEL_Y])
    const country = countries.get(code) ?? { code, name: null, rings: [], label: null }
    country.rings.push(...rings)
    // Named after the country itself, not a merged-in part.
    if (code === properties.ADM0_A3 || !country.name) {
      country.name = properties.NAME_EN
      country.label = label
    }
    countries.set(code, country)
  }

  const shapes = [...countries.values()]
    .filter((country) => country.rings.length > 0)
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((country) => {
      const points = country.rings.flat()
      const xs = points.map(([x]) => x)
      const ys = points.map(([, y]) => y)
      const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
      const d = country.rings
        .filter((ring) => ring.length >= 4)
        .map((ring) => `M${ring.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`)
        .join('')
      const [cx, cy] = country.label
      const inFrame = cx >= 0 && cx <= WIDTH && cy >= 0 && cy <= height
      const circle =
        size < SMALL && inFrame
          ? `<circle cx="${round(cx)}" cy="${round(cy)}" r="${SMALL_RADIUS}" fill-opacity="0.6" vector-effect="non-scaling-stroke"/>`
          : ''
      return `<g id="${idFor(country.name)}"><title>${country.name}</title><path d="${d}" vector-effect="non-scaling-stroke"/>${circle}</g>`
    })

  const ids = shapes.map((shape) => shape.match(/id="([^"]+)"/)[1])
  const duplicate = ids.find((id, index) => ids.indexOf(id) !== index)
  if (duplicate) throw new Error(`Two countries would share the id "${duplicate}"`)

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- Made with Natural Earth (public domain, naturalearthdata.com), commit ${NATURAL_EARTH_COMMIT}. Generated by scripts/region-maps.mjs. -->`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}">`,
    `<rect width="${WIDTH}" height="${height}" fill="${COLORS.sea}"/>`,
    `<g fill="${COLORS.land}" stroke="${COLORS.border}" stroke-width="0.6" stroke-linejoin="round">`,
    ...shapes,
    '</g>',
    '</svg>',
    '',
  ].join('\n')
}

async function readFeatures(file) {
  if (file) return JSON.parse(fs.readFileSync(file, 'utf8')).features
  const response = await fetch(NATURAL_EARTH_URL)
  if (!response.ok) throw new Error(`Couldn't download Natural Earth: ${response.status}`)
  return (await response.json()).features
}

const features = await readFeatures(process.argv[2])

for (const map of MAPS) {
  const svg = drawMap(features, map)
  for (const target of [path.join('presets', 'region-picker', map.file), map.example].filter(Boolean)) {
    fs.writeFileSync(path.join(REPO, target), svg)
    console.log(`${target}: ${(svg.length / 1024).toFixed(0)} KB, ${svg.match(/<g id=/g).length} countries`)
  }
}

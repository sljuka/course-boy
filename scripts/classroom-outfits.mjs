#!/usr/bin/env node
// Renders the classroom students' outfits (the 3D prototype) for Matko's four
// personas, from Kenney's CC0 skater outfits
// (src/assets/classroom/kenney-animated/skins/source): colours swapped, and
// each persona's features drawn over the face and the shirt, in Chromium, at
// 1024 px. Run after changing a recipe below:
//
//   node scripts/classroom-outfits.mjs
//
// The texture's layout (Kenney's): the face in the top left (eyes about
// (287, 220) and (357, 220), mouth about (322, 280), ears at (183, 220) and
// (443, 237)), the shirt below it, trousers bottom right, shoes top right.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const DIR = path.join(import.meta.dirname, '..', 'src', 'assets', 'classroom', 'kenney-animated', 'skins')
const SOURCE = path.join(DIR, 'source')

const SKIN = ['F58966', 'F69878', 'F59170', 'F47D59', 'F47B66', 'F59373', 'F58C6A', 'F58865', 'F59473', 'E4783E', 'F2654C']
const all = (colours, to) => Object.fromEntries(colours.map((colour) => [colour, to]))
const wink = (x, skin) => `
  <ellipse cx="${x}" cy="221" rx="20" ry="17" fill="#${skin}"/>
  <path d="M ${x - 15} 224 Q ${x} 210 ${x + 15} 224" fill="none" stroke="#220F0F" stroke-width="7" stroke-linecap="round"/>`

const OUTFITS = [
  {
    // A blue hoodie with drawstrings, brown hair, a wink.
    file: 'courseBoy.png',
    from: 'skaterMaleA.svg',
    map: { EA3031: '3B6FD0', F2654C: '4A80DA', F2664C: '4A80DA', EF4A37: '3F76D4', '4D160E': '5A3A22' },
    over: `${wink(357, 'F69878')}
      <path d="M 300 505 L 296 610 M 342 505 L 346 610" stroke="#F4F6FA" stroke-width="7" stroke-linecap="round"/>
      <circle cx="296" cy="614" r="7" fill="#F4F6FA"/><circle cx="346" cy="614" r="7" fill="#F4F6FA"/>`,
  },
  {
    // A purple hoodie, brown hair (the ponytail is 3D, student.tsx), a wink.
    file: 'courseGirl.png',
    from: 'skaterFemaleA.svg',
    map: { EA3031: '8A63D8', D22223: '7550C4', '220F0F': '6B4226' },
    over: wink(287, 'F69878'),
  },
  {
    // Light metal all over, a dark visor with happy eyes (the antenna and
    // ear discs are 3D, student.tsx).
    file: 'courseBot.png',
    from: 'skaterMaleA.svg',
    map: {
      ...all(SKIN, 'C9CED4'),
      '4D160E': 'AEB5BD',
      ...all(['EA3031', 'F2664C', 'EF4A37'], 'E6E9EC'),
      ...all(['195C86', '165279', '124163'], '8E969F'),
      '38BB96': 'F08A3C',
    },
    over: `
      <rect x="238" y="186" width="168" height="104" rx="44" fill="#1E2329"/>
      <path d="M 274 246 Q 293 222 312 246 M 332 246 Q 351 222 370 246" fill="none" stroke="#7FE6FF" stroke-width="9" stroke-linecap="round"/>
      <circle cx="322" cy="845" r="44" fill="#C9CED4" stroke="#8E969F" stroke-width="7"/>
      <circle cx="322" cy="845" r="16" fill="#F08A3C"/>`,
  },
  {
    // Green and spotted, one big eye, a smile with two fangs (the antennae
    // are 3D, student.tsx).
    file: 'courseMonster.png',
    from: 'skaterMaleA.svg',
    map: {
      ...all(SKIN, '79C46F'),
      '4D160E': '5FAE56',
      ...all(['EA3031', 'F2664C', 'EF4A37'], '6BB863'),
      ...all(['195C86', '165279', '124163'], '4E8F48'),
    },
    over: `
      <rect x="240" y="182" width="164" height="120" fill="#79C46F"/>
      <circle cx="322" cy="222" r="40" fill="#FFFFFF" stroke="#2B4A27" stroke-width="6"/>
      <circle cx="326" cy="226" r="18" fill="#1B1B1F"/><circle cx="333" cy="218" r="6" fill="#FFFFFF"/>
      <path d="M 288 276 Q 322 304 356 276" fill="#2B1414" stroke="#2B1414" stroke-width="6" stroke-linejoin="round"/>
      <path d="M 296 279 L 302 292 L 308 282 Z M 336 282 L 342 292 L 348 279 Z" fill="#FFFFFF"/>
      ${[[180, 150, 18], [470, 170, 14], [230, 330, 12], [420, 340, 16], [210, 600, 22], [430, 700, 18], [290, 840, 20], [400, 560, 14]]
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#5FAE56"/>`)
        .join('')}
      <circle cx="322" cy="845" r="40" fill="#5FAE56"/>`,
  },
]

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { height: 1024, width: 1024 } })
for (const { file, from, map, over } of OUTFITS) {
  let svg = fs.readFileSync(path.join(SOURCE, from), 'utf8')
  for (const [colour, to] of Object.entries(map)) svg = svg.replace(new RegExp(`#${colour}`, 'gi'), `#${to}`)
  svg = svg.replace('<svg ', '<svg width="1024" height="1024" viewBox="0 0 1024 1024" ').replace(/<\/svg>\s*$/, `${over}</svg>`)
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`)
  await page.screenshot({ clip: { height: 1024, width: 1024, x: 0, y: 0 }, path: path.join(DIR, file) })
  console.log(`wrote ${file}`)
}
await browser.close()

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
    // A blue hoodie with drawstrings, brown hair, both eyes open: the sleeves
    // and their elbow pads covered in a deeper blue (the hood is 3D,
    // persona-parts.ts). Kenney's small beard and gloves are skin, and the
    // knee pads and their strap are gone.
    file: 'courseBoy.png',
    from: 'skaterMaleA.svg',
    shapes: {
      // The beard.
      'fill="#4D160E" d="M322.45 288.6': 'fill="#F59473" d="M322.45 288.6',
      // The gloves: backs of the hands, and the fingers.
      'fill="#252525" d="M908.8 160.5': 'fill="#F69676" d="M908.8 160.5',
      'fill="#252525" d="M908.8 335 ': 'fill="#F69676" d="M908.8 335 ',
      'fill="#383838" d="M895.9 225.75': 'fill="#F58C6A" d="M895.9 225.75',
      'fill="#383838" d="M895.9 400.25': 'fill="#F58C6A" d="M895.9 400.25',
      'fill="#252525" d="M788.25 641': 'fill="#F69676" d="M788.25 641',
      'fill="#383838" d="M976.45 654': 'fill="#F58C6A" d="M976.45 654',
      // The knee pads and the strap across the trousers.
      'fill="#252525" d="M611 899.65': 'fill="none" d="M611 899.65',
      'fill="#191919" d="M673.65 891.7': 'fill="none" d="M673.65 891.7',
      'fill="#383838" d="M652.15 899.65': 'fill="none" d="M652.15 899.65',
      'fill="#191919" d="M787.65 907.65': 'fill="none" d="M787.65 907.65',
      'fill="#383838" d="M787.65 899.65': 'fill="none" d="M787.65 899.65',
    },
    map: { EA3031: '3B6FD0', F2654C: '4A80DA', F2664C: '4A80DA', EF4A37: '3F76D4', '4D160E': '5A3A22' },
    over: `
      <rect x="0" y="490" width="160" height="534" fill="#3566C4"/>
      <rect x="484" y="490" width="156" height="534" fill="#3566C4"/>
      <path d="M 300 505 L 296 610 M 342 505 L 346 610" stroke="#F4F6FA" stroke-width="7" stroke-linecap="round"/>
      <circle cx="296" cy="614" r="7" fill="#F4F6FA"/><circle cx="346" cy="614" r="7" fill="#F4F6FA"/>`,
  },
  {
    // A purple hoodie, brown hair (the ponytail is 3D, student.tsx), a wink.
    // The teal streak in Kenney's hair is brown like the rest (the heart on
    // the shirt keeps the teal).
    file: 'courseGirl.png',
    from: 'skaterFemaleA.svg',
    shapes: { 'fill="#38BB96" d="M332.2 182.6': 'fill="#6B4226" d="M332.2 182.6' },
    map: { EA3031: '8A63D8', D22223: '7550C4', '220F0F': '6B4226' },
    // Kenney's dark lips (brown with the hair's swap) and lip piercing are
    // covered with skin, and a plain smile drawn, like the boy's mouth.
    over: `${wink(287, 'F69878')}
      <ellipse cx="321" cy="265" rx="23" ry="19" fill="#F59473"/><circle cx="322" cy="283" r="7" fill="#F69474"/>
      <path d="M 309 262 Q 321 273 333 262" fill="none" stroke="#4D160E" stroke-width="6" stroke-linecap="round"/>`,
  },
  {
    // Light metal all over, white legs, white-and-black shoes, a dark visor
    // with happy eyes (the antenna and ear discs are 3D, persona-parts.ts).
    file: 'courseBot.png',
    from: 'skaterMaleA.svg',
    map: {
      ...all(SKIN, 'C9CED4'),
      '4D160E': 'AEB5BD',
      ...all(['EA3031', 'F2664C', 'EF4A37'], 'E6E9EC'),
      // White legs, lightly shaded, and white-and-black shoes.
      '195C86': 'E6E9EC',
      '165279': 'DCE0E4',
      '124163': 'CFD4D9',
      '38BB96': '25282C',
    },
    over: `
      <rect x="238" y="186" width="168" height="104" rx="44" fill="#1E2329"/>
      <path d="M 274 246 Q 293 222 312 246 M 332 246 Q 351 222 370 246" fill="none" stroke="#7FE6FF" stroke-width="9" stroke-linecap="round"/>
      <circle cx="322" cy="845" r="44" fill="#C9CED4" stroke="#8E969F" stroke-width="7"/>
      <circle cx="322" cy="845" r="16" fill="#F08A3C"/>`,
  }
]

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { height: 1024, width: 1024 } })
for (const { file, from, map, over, shapes = {} } of OUTFITS) {
  let svg = fs.readFileSync(path.join(SOURCE, from), 'utf8')
  // One shape recoloured on its own (`shapes`, its markup before and after),
  // before the colour swaps.
  for (const [before, after] of Object.entries(shapes)) {
    if (!svg.includes(before)) throw new Error(`${file}: no shape ${before}`)
    svg = svg.replace(before, after)
  }
  for (const [colour, to] of Object.entries(map)) svg = svg.replace(new RegExp(`#${colour}`, 'gi'), `#${to}`)
  svg = svg.replace('<svg ', '<svg width="1024" height="1024" viewBox="0 0 1024 1024" ').replace(/<\/svg>\s*$/, `${over}</svg>`)
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`)
  await page.screenshot({ clip: { height: 1024, width: 1024, x: 0, y: 0 }, path: path.join(DIR, file) })
  console.log(`wrote ${file}`)
}
await browser.close()

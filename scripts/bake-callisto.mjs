// Draws Callisto's surface for the landing scene's view from Callisto (the
// landing-scene prototype) and saves it with the scene's other files:
// callisto.jpg (its colours) and callisto-heights.png (its heights). They're
// drawn in code (callistoTextures in src/components/landing/space-textures.ts)
// but only once, here, so the app doesn't redraw them at every start. Run it
// after changing that code:
//
//   node scripts/bake-callisto.mjs
//
// It builds the app with --mode bake (the only build that can hand the
// pictures out), opens it, takes them, and builds it again as usual.

import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { APP_DIR, launchApp, waitFor } from '../e2e/launch.mjs'

const OUT = path.join(APP_DIR, 'src/assets/landing/local/space')

execSync('npx vite build --mode bake', { cwd: APP_DIR, stdio: 'inherit' })
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'matko-bake-'))
const { app, page } = await launchApp({ userData, profile: null })
try {
  await waitFor(page, () => typeof window.bakeCallisto === 'function', { timeout: 30_000 })
  const [colours, heights] = await page.evaluate(() => window.bakeCallisto())
  const bytes = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  fs.writeFileSync(path.join(OUT, 'callisto.jpg'), bytes(colours))
  fs.writeFileSync(path.join(OUT, 'callisto-heights.png'), bytes(heights))
  console.log(`Saved callisto.jpg and callisto-heights.png in ${OUT}`)
} finally {
  await app.close()
  fs.rmSync(userData, { recursive: true, force: true })
}
execSync('npx vite build', { cwd: APP_DIR, stdio: 'inherit' })

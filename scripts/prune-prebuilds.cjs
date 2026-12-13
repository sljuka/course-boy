// electron-builder's afterPack hook (SLJ-247): the P2P packages' native
// modules come with prebuilt binaries for every platform they support
// (`prebuilds/<platform>-<arch>/`: macOS, Windows, Linux, Android, iOS…), and
// electron-builder copies them all into every package. The app only ever runs
// on the platform it was built for (each release build runs on its own runner,
// see .github/workflows/release.yml), so the others are deleted here, as
// seeder/Dockerfile does for the seeder's image. About 230 MB less on macOS.
//
// Runs on the packed app before it's signed and made into an installer.
// `npm run check:packaged` checks that no other platform's binaries ship and
// that the Bare worker still starts.

const fs = require('node:fs')
const path = require('node:path')

// electron-builder's Arch enum (builder-util), by number.
const ARCH_NAMES = { 0: 'ia32', 1: 'x64', 2: 'armv7l', 3: 'arm64', 4: 'universal' }

// The prebuilds folders this build keeps.
function keptFolders(platform, arch) {
  const node = platform === 'mas' ? 'darwin' : platform
  if (arch === 'universal') return [`${node}-x64`, `${node}-arm64`]
  return [`${node}-${arch}`]
}

// Every `prebuilds` folder under a node_modules folder, nested packages too.
function findPrebuilds(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const full = path.join(dir, entry.name)
    if (entry.name === 'prebuilds') found.push(full)
    else findPrebuilds(full, found)
  }
  return found
}

function appDir(context) {
  const resources =
    context.electronPlatformName === 'darwin' || context.electronPlatformName === 'mas'
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(context.appOutDir, 'resources')
  return path.join(resources, 'app')
}

module.exports = async function prunePrebuilds(context) {
  const arch = ARCH_NAMES[context.arch]
  if (!arch) throw new Error(`prune-prebuilds: unknown architecture ${context.arch}`)
  const keep = keptFolders(context.electronPlatformName, arch)
  const nodeModules = path.join(appDir(context), 'node_modules')
  if (!fs.existsSync(nodeModules)) throw new Error(`prune-prebuilds: no node_modules at ${nodeModules}`)

  let removed = 0
  for (const prebuilds of findPrebuilds(nodeModules)) {
    for (const entry of fs.readdirSync(prebuilds, { withFileTypes: true })) {
      if (!entry.isDirectory() || keep.includes(entry.name)) continue
      fs.rmSync(path.join(prebuilds, entry.name), { force: true, recursive: true })
      removed += 1
    }
  }
  console.log(`  • prune-prebuilds: kept ${keep.join(', ')}, removed ${removed} other platforms' folders`)
}

// Rebuilds both stand-in models and their published files:
//   node scripts/showcase/build-standins.mjs
// Raw files go to scripts/showcase/out/ (not published). Optimised files and stats.json go to
// projects/<slug>/model/, which the assembler publishes only when publishShowcase is true.
import { execFileSync } from 'node:child_process'
import { readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..')
const run = (...args) => execFileSync('node', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop()

run(join(here, 'make-standin.mjs'))
for (const slug of ['notre-dame', 'sagrada-familia']) {
  const raw = join(here, 'out', slug)
  const model = join(repo, 'projects', slug, 'model')
  const stats = { standIn: true }
  stats.building = JSON.parse(run(join(here, 'optimise.mjs'), join(raw, 'building.glb'), model, '--name', 'building', '--lite'))
  stats.zones = {}
  for (const file of (await readdir(raw)).filter(f => f.startsWith('zone-'))) {
    const id = file.replace(/^zone-|\.glb$/g, '')
    stats.zones[id] = JSON.parse(run(join(here, 'optimise.mjs'), join(raw, file), model, '--name', `zone-${id}`, '--lite'))
  }
  stats.assets = {}
  for (const file of await readdir(join(raw, 'assets'))) {
    const id = file.replace(/\.glb$/, '')
    stats.assets[id] = JSON.parse(run(join(here, 'optimise.mjs'), join(raw, 'assets', file), join(model, 'assets'), '--name', id, '--no-instancing'))
  }
  await writeFile(join(model, 'stats.json'), JSON.stringify(stats, null, 2) + '\n')
  console.log(`${slug}: ${(stats.building.full.bytes / 1024).toFixed(0)} KB full, ${(stats.building.lite.bytes / 1024).toFixed(0)} KB phone, ${Object.keys(stats.assets).length} assets`)
}

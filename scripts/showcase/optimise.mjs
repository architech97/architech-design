// Turns a raw Blender (or stand-in) GLB into the files the showcase viewer loads.
//
//   node scripts/showcase/optimise.mjs <input.glb> <output-folder> [--name building] [--lite] [--no-instancing]
//
// Writes <name>.glb (desktop) and, with --lite, <name>-lite.glb (phones). Prints a stats line as JSON
// that can be pasted into model.json.
//
// Why a script of our own: gltf-transform's stock instance() moves every instanced batch to the scene
// root. That breaks the part grouping (part_<Name> Empties) the exploded view and element explorer need.
// Here repeated meshes are instanced inside their own part, and the first copy of each asset_<Name>
// stays a real node so the asset library's "See it in place" can still find it.

import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshGPUInstancing } from '@gltf-transform/extensions'
import { dedup, prune, weld, simplify, textureCompress, meshopt, getBounds } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { Matrix4, Vector3, Quaternion } from 'three'
import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

const args = process.argv.slice(2)
const [input, outDir] = args
if (!input || !outDir) {
  console.error('Usage: node scripts/showcase/optimise.mjs <input.glb> <output-folder> [--name building] [--lite] [--no-instancing]')
  process.exit(1)
}
const flag = name => args.includes(name)
const option = (name, fallback) => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : fallback }
const name = option('--name', 'building')
const MIN_COPIES = 3 // a mesh used fewer times than this stays as plain nodes

await MeshoptEncoder.ready
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })

const isPart = n => /^part_/.test(n.getName())
const isAsset = n => /^asset_/.test(n.getName())
const isCollider = n => /^walk_(floor|walls)$/.test(n.getName())

function parentOf (node) {
  return node.listParents().find(p => p.propertyType === 'Node') ?? null
}
function ancestors (node) {
  const list = []
  for (let p = parentOf(node); p; p = parentOf(p)) list.push(p)
  return list
}
const worldOf = node => new Matrix4().fromArray(node.getWorldMatrix())

// Instance repeated meshes inside each part. Returns how many nodes were folded into batches.
function instanceWithinParts (document) {
  const root = document.getRoot()
  const ext = document.createExtension(EXTMeshGPUInstancing).setRequired(true)
  const buffer = root.listBuffers()[0]
  const firstAsset = new Set()
  const seenAssetNames = new Set()
  // The first node of each asset name, in file order, is kept whole.
  for (const node of root.listNodes()) {
    // Blender names repeats asset_X.001, asset_X.002; they are copies of the same asset.
    const key = node.getName().replace(/(\.\d{3}|_\d+)$/, '')
    if (isAsset(node) && !seenAssetNames.has(key)) {
      seenAssetNames.add(key)
      firstAsset.add(node)
    }
  }
  const groups = new Map()
  for (const node of root.listNodes()) {
    const mesh = node.getMesh()
    if (!mesh || node.listChildren().length || node.getCamera() || node.getSkin() || isCollider(node)) continue
    const chain = ancestors(node)
    if (chain.some(a => firstAsset.has(a))) continue
    const part = chain.find(isPart)
    if (!part) continue
    const key = `${part.getName()}|${root.listMeshes().indexOf(mesh)}`
    if (!groups.has(key)) groups.set(key, { part, mesh, nodes: [] })
    groups.get(key).nodes.push(node)
  }
  let folded = 0
  let batch = 0
  for (const { part, mesh, nodes } of groups.values()) {
    if (nodes.length < MIN_COPIES) continue
    const partInverse = worldOf(part).invert()
    const t = []; const r = []; const s = []
    const m = new Matrix4(); const pos = new Vector3(); const quat = new Quaternion(); const scl = new Vector3()
    for (const node of nodes) {
      m.multiplyMatrices(partInverse, worldOf(node)).decompose(pos, quat, scl)
      t.push(pos.x, pos.y, pos.z); r.push(quat.x, quat.y, quat.z, quat.w); s.push(scl.x, scl.y, scl.z)
    }
    const accessor = (array, type) => document.createAccessor().setType(type).setArray(new Float32Array(array)).setBuffer(buffer)
    const instancing = ext.createInstancedMesh()
      .setAttribute('TRANSLATION', accessor(t, 'VEC3'))
      .setAttribute('ROTATION', accessor(r, 'VEC4'))
      .setAttribute('SCALE', accessor(s, 'VEC3'))
    const holder = document.createNode(`batch_${part.getName().slice(5)}_${++batch}`).setMesh(mesh).setExtension('EXT_mesh_gpu_instancing', instancing)
    part.addChild(holder)
    for (const node of nodes) node.dispose()
    folded += nodes.length
  }
  // Asset groups whose meshes all moved into batches are now empty; drop them.
  for (const node of root.listNodes()) {
    if (isAsset(node) && !firstAsset.has(node) && !node.getMesh() && countDescendantMeshes(node) === 0) {
      for (const child of node.listChildren()) child.dispose()
      node.dispose()
    }
  }
  if (!folded) ext.dispose()
  return folded
}
function countDescendantMeshes (node) {
  let n = 0
  for (const child of node.listChildren()) n += (child.getMesh() ? 1 : 0) + countDescendantMeshes(child)
  return n
}

function triangles (document) {
  let count = 0
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh || isCollider(node)) continue
    const copies = node.getExtension('EXT_mesh_gpu_instancing')?.getAttribute('TRANSLATION')?.getCount() ?? 1
    for (const prim of mesh.listPrimitives()) {
      const n = prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION').getCount()
      count += (n / 3) * copies
    }
  }
  return Math.round(count)
}

async function build (lite) {
  const document = await io.read(input)
  await document.transform(
    dedup(),
    prune({ keepLeaves: true, keepExtras: true }),
    weld(),
  )
  const folded = flag('--no-instancing') ? 0 : instanceWithinParts(document)
  const tris = triangles(document)
  const transforms = []
  if (lite) transforms.push(simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.002, lockBorder: true }))
  if (document.getRoot().listTextures().length) {
    transforms.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: lite ? [1024, 1024] : [2048, 2048] }))
  }
  transforms.push(prune({ keepLeaves: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await document.transform(...transforms)
  const file = join(outDir, lite ? `${name}-lite.glb` : `${name}.glb`)
  await io.write(file, document)
  const bytes = (await stat(file)).size
  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0]
  const bounds = getBounds(scene)
  return {
    file,
    bytes,
    folded,
    triangles: lite ? triangles(document) : tris,
    parts: document.getRoot().listNodes().filter(isPart).length,
    textures: document.getRoot().listTextures().length,
    size: bounds.max.map((v, i) => +(v - bounds.min[i]).toFixed(1)),
  }
}

await mkdir(outDir, { recursive: true })
const full = await build(false)
const result = { full: { bytes: full.bytes, triangles: full.triangles }, parts: full.parts, textures: full.textures, size: full.size, instancedNodes: full.folded }
if (flag('--lite')) {
  const lite = await build(true)
  result.lite = { bytes: lite.bytes, triangles: lite.triangles }
}
console.log(JSON.stringify(result))

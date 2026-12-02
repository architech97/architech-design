// Reads the naming convention out of a loaded glTF scene. No WebGL here, so it also runs in Node tests.
//   part_<Name>       a part of the building (exploded view, element list)
//   asset_<Name>      a placed element that also has its own file in the asset library
//   hs_<id>           hotspot
//   view_<id>         preset camera
//   walk_<NN>_<Name>  walkthrough station, in route order
//   walk_floor / walk_walls  hidden collision meshes
// three.js makes repeated node names unique by adding _1, _2 and so on, and Blender's .001 arrives as 001;
// both suffixes are ignored here, so names should not otherwise end in digits.

import { Box3, Vector3 } from 'three'

export const prettify = name => {
  const words = name.replace(/^(part|asset|hs|view)_/, '').replace(/^walk_\d+_/, '').replace(/(_\d+|\d{3})$/, '').replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// three.js adds _1, _2 to repeated names, and drops the dot from Blender's .001 suffixes.
export const baseName = name => name.replace(/(_\d+|\d{3})$/, '')

export function indexModel (root, config = {}) {
  const parts = []
  const hotspots = []
  const views = []
  const stations = []
  const assetNodes = new Map()
  const colliders = { floor: [], walls: [] }
  const meshes = []

  root.updateMatrixWorld(true)
  root.traverse(object => {
    const name = object.name || ''
    if (name === 'walk_floor' || name === 'walk_walls' || /^walk_(floor|walls)_\d+$/.test(name)) {
      object.traverse(o => { if (o.isMesh) (name.startsWith('walk_floor') ? colliders.floor : colliders.walls).push(o) })
      object.visible = false
      return
    }
    if (/^part_/.test(name)) {
      const id = baseName(name).slice(5)
      const info = config.parts?.[id] ?? {}
      parts.push({ id, name, object, label: info.label ?? prettify(name), note: info.note ?? object.userData?.note ?? '', category: object.userData?.category ?? '' })
    } else if (/^asset_/.test(name)) {
      const key = baseName(name)
      if (!assetNodes.has(key)) assetNodes.set(key, object)
    } else if (/^hs_/.test(name)) {
      const id = name.slice(3)
      const info = config.hotspots?.[id] ?? {}
      hotspots.push({ id, object, position: object.getWorldPosition(new Vector3()), label: info.label ?? prettify(name), text: info.text ?? '', asset: info.asset ?? null })
    } else if (/^view_/.test(name) && object.isCamera) {
      const id = name.slice(5)
      const info = config.views?.[id] ?? {}
      views.push({ id, camera: object, label: info.label ?? prettify(name) })
    } else if (/^walk_\d+_/.test(name)) {
      const order = Number(name.match(/^walk_(\d+)_/)[1])
      const key = name.replace(/^walk_/, '')
      const info = config.stations?.[key] ?? {}
      stations.push({ key, order, object, position: object.getWorldPosition(new Vector3()), label: info.label ?? prettify(name), caption: info.caption ?? '' })
    }
    if (object.isMesh) meshes.push(object)
  })
  stations.sort((a, b) => a.order - b.order)
  // Keep views in the order model.json lists them, then any extras the file adds.
  const viewOrder = Object.keys(config.views ?? {})
  views.sort((a, b) => (viewOrder.indexOf(a.id) + 1 || 999) - (viewOrder.indexOf(b.id) + 1 || 999))

  const bounds = new Box3()
  for (const part of parts) bounds.expandByObject(part.object)
  if (bounds.isEmpty()) bounds.setFromObject(root)

  return { parts, hotspots, views, stations, assetNodes, colliders, meshes: meshes.filter(m => m.visible !== false && !colliders.floor.includes(m) && !colliders.walls.includes(m)), bounds }
}

// The nearest named thing above a clicked mesh: an asset, an element with its own notes, or a part.
export function elementFor (object) {
  let element = null
  for (let o = object; o; o = o.parent) {
    const name = o.name || ''
    if (/^asset_/.test(name)) return { kind: 'asset', key: baseName(name), object: o }
    if (!element && o.userData && (o.userData.category || o.userData.note) && !/^part_/.test(name)) element = { kind: 'element', object: o }
    if (/^part_/.test(name)) return element ?? { kind: 'part', key: baseName(name).slice(5), object: o }
  }
  return element
}

// Where each part moves in the exploded view, in world space, at full explosion.
export function explodeOffsets (parts, bounds) {
  const centre = bounds.getCenter(new Vector3())
  const size = bounds.getSize(new Vector3())
  const reach = Math.max(size.x, size.z) * 0.45
  return parts.map(part => {
    const box = new Box3().setFromObject(part.object)
    if (box.isEmpty()) return new Vector3()
    const c = box.getCenter(new Vector3())
    const offset = new Vector3(c.x - centre.x, 0, c.z - centre.z)
    const flat = offset.length()
    if (flat > 1e-3) offset.multiplyScalar(Math.min(1, flat / reach) * 0.7)
    // Parts that sit high (roofs, vaults, spires) lift; parts that sit low stay down.
    const lift = (box.min.y - bounds.min.y) / Math.max(size.y, 1e-3)
    offset.y = lift * size.y * 0.9
    return offset
  })
}

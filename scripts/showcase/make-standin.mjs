// Builds the procedural stand-in cathedrals used until Navneet's own exports arrive.
// Every shape here is generated, so the stand-ins carry no third-party asset or licence.
// They follow the same Blender naming convention the real exports will use (docs/blender-export.md):
//   part_<Name>      Empty that groups one part of the building
//   asset_<Name>     one modelled element, placed as an instance; also exported alone
//   hs_<id>          hotspot Empty
//   view_<id>        preset camera
//   walk_<NN>_<Name> walkthrough station Empty, in route order
//   walk_floor, walk_walls  hidden collision meshes
// Output: raw GLB files under scripts/showcase/out/<slug>/, which optimise.mjs turns into the
// published full and phone files.
//
// Usage: node scripts/showcase/make-standin.mjs

import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// GLTFExporter writes binary files through FileReader, which Node does not have.
globalThis.FileReader ??= class {
  readAsArrayBuffer (blob) { blob.arrayBuffer().then(buffer => { this.result = buffer; this.onloadend?.() }) }
  readAsDataURL (blob) {
    blob.arrayBuffer().then(buffer => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`
      this.onloadend?.()
    })
  }
}

const here = dirname(fileURLToPath(import.meta.url))
const outRoot = join(here, 'out')

const mat = (name, color, extra = {}) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.85, metalness: 0, ...extra })
const M = {
  stone: mat('Stone', 0xd2c7b5),
  stoneDark: mat('Stone_Weathered', 0xb3a893),
  lead: mat('Roof_Lead', 0x5d6873, { roughness: 0.6, metalness: 0.2 }),
  glass: mat('Glass', 0x34507f, { roughness: 0.2, emissive: 0x1a2a55, emissiveIntensity: 0.6 }),
  glassWarm: mat('Glass_Warm', 0xb5562c, { roughness: 0.2, emissive: 0x5a2410, emissiveIntensity: 0.7 }),
  wood: mat('Oak', 0x6e4b30, { roughness: 0.7 }),
  floor: mat('Floor_Stone', 0xa69c8c),
  ground: mat('Ground', 0x8e8a7e, { roughness: 1 }),
  mosaic: mat('Mosaic', 0xc9a227, { roughness: 0.4, metalness: 0.3 }),
  collider: new THREE.MeshBasicMaterial({ name: 'Collider', color: 0xff00ff }),
}

// Geometry is created once and shared, so repeated elements export as one mesh used many times.
const geoCache = new Map()
const geo = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key) }
const box = (w, h, d) => geo(`box ${w} ${h} ${d}`, () => new THREE.BoxGeometry(w, h, d))
const cyl = (rt, rb, h, seg = 16) => geo(`cyl ${rt} ${rb} ${h} ${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg))

function mesh (name, geometry, material, x = 0, y = 0, z = 0, extras) {
  const m = new THREE.Mesh(geometry, material)
  m.name = name
  m.position.set(x, y, z)
  if (extras) m.userData = extras
  return m
}
function group (name, extras) {
  const g = new THREE.Group()
  g.name = name
  if (extras) g.userData = extras
  return g
}
// A box placed by its min and max corners, handy for walls.
function slab (name, material, [x0, y0, z0], [x1, y1, z1]) {
  return mesh(name, box(+(x1 - x0).toFixed(3), +(y1 - y0).toFixed(3), +(z1 - z0).toFixed(3)), material, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
}
function empty (name, x, y, z, extras) {
  const o = new THREE.Object3D()
  o.name = name
  o.position.set(x, y, z)
  if (extras) o.userData = extras
  return o
}
function camera (name, from, to, fov = 45) {
  const c = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 2000)
  c.name = name
  c.position.set(...from)
  c.lookAt(new THREE.Vector3(...to))
  c.userData = { target: to }
  return c
}

// ---------- Shared element builders (each returns a Group at its own origin) ----------

function roseWindow (glass) {
  const g = group('asset_Rose_Window', { category: 'Window', material: 'Stone tracery, stained glass', note: 'Stand-in: twelve spokes and a ring of oculi.' })
  g.add(mesh('Rose_Frame', geo('rose frame', () => new THREE.TorusGeometry(4.6, 0.35, 10, 48)), M.stone))
  g.add(mesh('Rose_Inner_Ring', geo('rose inner', () => new THREE.TorusGeometry(1.4, 0.22, 8, 32)), M.stone))
  g.add(mesh('Rose_Glass', geo('rose glass', () => new THREE.CircleGeometry(4.5, 48)), glass, 0, 0, -0.05))
  const spoke = geo('rose spoke', () => new THREE.BoxGeometry(0.18, 3.2, 0.25))
  const oculus = geo('rose oculus', () => new THREE.TorusGeometry(0.55, 0.1, 6, 20))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const s = mesh(`Rose_Spoke_${i + 1}`, spoke, M.stone, Math.sin(a) * 2.95, Math.cos(a) * 2.95, 0)
    s.rotation.z = -a
    g.add(s)
    g.add(mesh(`Rose_Oculus_${i + 1}`, oculus, M.stone, Math.sin(a + Math.PI / 12) * 3.7, Math.cos(a + Math.PI / 12) * 3.7, 0))
  }
  return g
}

function gothicPortal () {
  const g = group('asset_Portal', { category: 'Portal', material: 'Carved limestone', note: 'Stand-in: jambs, three receding archivolts and a tympanum.' })
  for (let i = 0; i < 3; i++) {
    const w = 2.4 + i * 0.6
    g.add(mesh(`Portal_Jamb_L_${i + 1}`, cyl(0.22, 0.22, 7, 10), M.stoneDark, -w, 3.5, -i * 0.5))
    g.add(mesh(`Portal_Jamb_R_${i + 1}`, cyl(0.22, 0.22, 7, 10), M.stoneDark, w, 3.5, -i * 0.5))
    const arch = mesh(`Portal_Archivolt_${i + 1}`, geo(`archivolt ${i}`, () => new THREE.TorusGeometry(w, 0.25, 8, 24, Math.PI)), M.stone, 0, 7, -i * 0.5)
    g.add(arch)
  }
  g.add(mesh('Portal_Tympanum', geo('tympanum', () => new THREE.CircleGeometry(2.3, 24, 0, Math.PI)), M.stoneDark, 0, 7, -1.1))
  g.add(mesh('Portal_Trumeau', cyl(0.25, 0.3, 7, 10), M.stone, 0, 3.5, -1.0))
  return g
}

function gargoyle () {
  const g = group('asset_Gargoyle', { category: 'Sculpture', material: 'Limestone', note: 'Stand-in: a water spout with a beast head.' })
  const body = mesh('Gargoyle_Body', box(0.6, 0.6, 2.2), M.stoneDark, 0, 0, 1.1)
  g.add(body)
  g.add(mesh('Gargoyle_Head', geo('garg head', () => new THREE.SphereGeometry(0.5, 12, 10)), M.stoneDark, 0, 0.1, 2.4))
  const snout = mesh('Gargoyle_Snout', geo('garg snout', () => new THREE.ConeGeometry(0.28, 0.9, 10)), M.stoneDark, 0, 0, 3.0)
  snout.rotation.x = Math.PI / 2
  g.add(snout)
  for (const s of [-1, 1]) {
    const wing = mesh(`Gargoyle_Wing_${s < 0 ? 'L' : 'R'}`, box(0.12, 0.9, 1.3), M.stoneDark, s * 0.45, 0.5, 1.0)
    wing.rotation.z = s * 0.5
    g.add(wing)
  }
  return g
}

function pinnacle () {
  const g = group('asset_Pinnacle', { category: 'Pinnacle', material: 'Limestone', note: 'Stand-in: a square shaft, gablets and a crocketed spirelet.' })
  g.add(mesh('Pinnacle_Shaft', box(1.2, 2.4, 1.2), M.stone, 0, 1.2, 0))
  const spire = mesh('Pinnacle_Spirelet', geo('pin spire', () => new THREE.ConeGeometry(0.75, 3.4, 4)), M.stone, 0, 4.1, 0)
  spire.rotation.y = Math.PI / 4
  g.add(spire)
  g.add(mesh('Pinnacle_Finial', geo('pin finial', () => new THREE.SphereGeometry(0.2, 8, 6)), M.stone, 0, 5.9, 0))
  return g
}

function flyingButtress (side) {
  const g = group('asset_Flying_Buttress', { category: 'Structure', material: 'Limestone', note: 'Carries the thrust of the nave vault over the aisle to the outer pier.' })
  // Outer pier, then the flyer leaning in to the clerestory wall at x = 0 (relative).
  g.add(mesh('Buttress_Pier', box(1.6, 15, 2), M.stone, side * 12.6, 7.5, 0))
  const flyer = mesh('Buttress_Flyer', box(13.2, 0.9, 1.2), M.stone, side * 6.4, 17.5, 0)
  flyer.rotation.z = side * -0.32
  g.add(flyer)
  g.add(mesh('Buttress_Pinnacle_Base', box(1.6, 0.4, 2), M.stone, side * 12.6, 15.2, 0))
  return g
}

function nativityPortal () {
  const g = group('asset_Nativity_Portal', { category: 'Façade', material: 'Montjuïc sandstone', note: 'Stand-in: three stacked portals with a cypress-like crown.' })
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 7
    const h = i === 1 ? 14 : 10
    g.add(mesh(`Nativity_Arch_${i + 1}`, geo(`nat arch ${h}`, () => new THREE.TorusGeometry(2.6, 0.5, 10, 24, Math.PI)), M.stone, x, h, 0))
    g.add(mesh(`Nativity_Jamb_L_${i + 1}`, cyl(0.45, 0.6, h, 10), M.stone, x - 2.6, h / 2, 0))
    g.add(mesh(`Nativity_Jamb_R_${i + 1}`, cyl(0.45, 0.6, h, 10), M.stone, x + 2.6, h / 2, 0))
    g.add(mesh(`Nativity_Gable_${i + 1}`, geo(`nat gable ${h}`, () => new THREE.ConeGeometry(3.4, h * 0.7, 5)), M.stoneDark, x, h + 2.6 + h * 0.35, -0.4))
  }
  g.add(mesh('Nativity_Cypress', geo('nat cypress', () => new THREE.ConeGeometry(2.2, 12, 8)), mat('Cypress_Green', 0x3c6b4a), 0, 34, -0.6))
  return g
}

function branchingColumn () {
  const g = group('asset_Branching_Column', { category: 'Column', material: 'Porphyry and basalt', note: 'Stand-in: a fluted trunk that splits into four branches carrying the canopy.' })
  g.add(mesh('Column_Base', cyl(1.1, 1.3, 1.2, 12), M.stoneDark, 0, 0.6, 0))
  g.add(mesh('Column_Trunk', geo('col trunk', () => new THREE.CylinderGeometry(0.7, 0.95, 14, 12, 1)), M.stone, 0, 7.6, 0))
  g.add(mesh('Column_Knot', geo('col knot', () => new THREE.SphereGeometry(1.15, 14, 10)), M.stoneDark, 0, 15, 0))
  const branch = geo('col branch', () => new THREE.CylinderGeometry(0.35, 0.55, 9, 10))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const b = mesh(`Column_Branch_${i + 1}`, branch, M.stone, Math.cos(a) * 2.3, 19, Math.sin(a) * 2.3)
    b.lookAt(Math.cos(a) * 6, 25, Math.sin(a) * 6)
    b.rotateX(Math.PI / 2)
    g.add(b)
  }
  return g
}

function towerTip () {
  const g = group('asset_Tower_Tip', { category: 'Pinnacle', material: 'Venetian glass mosaic', note: 'Stand-in: the bishop’s mitre-like finial with a cross.' })
  g.add(mesh('Tip_Shaft', cyl(0.8, 1.6, 6, 12), M.mosaic, 0, 3, 0))
  g.add(mesh('Tip_Ball', geo('tip ball', () => new THREE.SphereGeometry(1.0, 14, 10)), M.mosaic, 0, 6.8, 0))
  g.add(mesh('Tip_Cross_V', box(0.35, 3, 0.35), M.mosaic, 0, 9.2, 0))
  g.add(mesh('Tip_Cross_H', box(1.8, 0.35, 0.35), M.mosaic, 0, 9.6, 0))
  return g
}

function hyperboloidWindow () {
  const g = group('asset_Hyperboloid_Window', { category: 'Window', material: 'Stone, coloured glass', note: 'Stand-in: a ruled hyperboloid that lets light in through its waist.' })
  const pts = []
  for (let i = 0; i <= 16; i++) {
    const y = -1.5 + (3 * i) / 16
    pts.push(new THREE.Vector2(0.9 * Math.sqrt(1 + (y * y) / 0.8), y))
  }
  const h = mesh('Hyperboloid_Shell', geo('hyperboloid', () => new THREE.LatheGeometry(pts, 24)), M.stone)
  h.rotation.x = Math.PI / 2
  g.add(h)
  g.add(mesh('Hyperboloid_Glass', geo('hyp glass', () => new THREE.CircleGeometry(0.88, 24)), M.glassWarm, 0, 0, 0.02))
  return g
}

function paraboloidTowerGeometry (radius, height) {
  const pts = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    pts.push(new THREE.Vector2(radius * Math.sqrt(Math.max(0, 1 - t)) + 0.05, t * height))
  }
  return new THREE.LatheGeometry(pts, 20)
}

function place (source, x, y, z, ry = 0, s = 1) {
  const c = source.clone()
  c.position.set(x, y, z)
  c.rotation.y = ry
  c.scale.setScalar(s)
  return c
}

// ---------- Notre-Dame stand-in ----------

function notreDame () {
  const root = group('NotreDame_StandIn', { standIn: true })
  const interior = group('part_Furnishings', { category: 'Furnishings', note: 'Interior zone: loaded as the visitor approaches the doors.' })

  // West front faces +Z. Nave interior runs z = -55 .. 60, x = -14 .. 14.
  const front = group('part_West_Front', { category: 'Façade', note: 'Twin towers, the rose window and three portals.' })
  front.add(slab('Tower_South', M.stone, [4, 0, 58], [14, 62, 68]))
  front.add(slab('Tower_North', M.stone, [-14, 0, 58], [-4, 62, 68]))
  front.add(slab('Front_Centre_Left', M.stone, [-4, 0, 60], [-2.2, 44, 64]))
  front.add(slab('Front_Centre_Right', M.stone, [2.2, 0, 60], [4, 44, 64]))
  front.add(slab('Front_Over_Door', M.stone, [-2.2, 9, 60], [2.2, 44, 64]))
  front.add(slab('Gallery_Of_Kings', M.stoneDark, [-14.2, 15, 66.5], [14.2, 18, 68.4]))
  const portal = gothicPortal()
  front.add(place(portal, 0, 0, 64.6))
  front.add(place(portal, -9, 0, 68.4, 0, 0.75))
  front.add(place(portal, 9, 0, 68.4, 0, 0.75))
  const rose = roseWindow(M.glass)
  front.add(place(rose, 0, 28, 64.2))
  const garg = gargoyle()
  for (const [x, z, ry] of [[-14.2, 68.2, -0.6], [-3.8, 68.2, 0.6], [3.8, 68.2, -0.6], [14.2, 68.2, 0.6], [-14.2, 57.8, -2.5], [14.2, 57.8, 2.5]]) {
    front.add(place(garg, x, 50, z, ry, 0.9))
  }
  root.add(front)

  const nave = group('part_Nave_Walls', { category: 'Walls', note: 'Aisle walls, clerestory and the east end.' })
  for (const s of [-1, 1]) {
    nave.add(slab(`Aisle_Wall_${s < 0 ? 'N' : 'S'}`, M.stone, [s < 0 ? -14.8 : 13.8, 0, -56], [s < 0 ? -13.8 : 14.8, 11, 58]))
    nave.add(slab(`Clerestory_${s < 0 ? 'N' : 'S'}`, M.stone, [s < 0 ? -6.6 : 5.8, 11, -56], [s < 0 ? -5.8 : 6.6, 22, 60]))
    const roof = slab(`Aisle_Roof_${s < 0 ? 'N' : 'S'}`, M.lead, [s < 0 ? -14.8 : 5.8, 11.2, -56], [s < 0 ? -5.8 : 14.8, 11.6, 58])
    roof.rotation.z = s * 0.12
    nave.add(roof)
    for (let i = 0; i < 9; i++) {
      nave.add(mesh(`Clerestory_Window_${s < 0 ? 'N' : 'S'}_${i + 1}`, box(0.1, 6, 3), M.glass, s * 6.65, 16.5, -48 + i * 12))
    }
  }
  nave.add(slab('East_End', M.stone, [-14.8, 0, -57], [14.8, 22, -55.6]))
  root.add(nave)

  const piers = group('part_Arcade_Piers', { category: 'Structure', note: 'Round piers carrying the nave arcade.' })
  for (const s of [-1, 1]) {
    for (let z = -48; z <= 52; z += 8) {
      piers.add(mesh(`Pier_${s < 0 ? 'N' : 'S'}_${z}`, cyl(0.9, 0.95, 11, 14), M.stone, s * 6.2, 5.5, z, { category: 'Pier', material: 'Limestone' }))
    }
  }
  root.add(piers)

  const vault = group('part_Vaults', { category: 'Vault', note: 'Barrel stand-in for the sexpartite rib vaults.' })
  const barrel = mesh('Nave_Vault', geo('nd barrel', () => new THREE.CylinderGeometry(6, 6, 116, 24, 1, true, Math.PI / 2, Math.PI)), M.stone, 0, 22, 2)
  barrel.rotation.x = Math.PI / 2
  vault.add(barrel)
  const rib = geo('nd rib', () => new THREE.TorusGeometry(5.95, 0.22, 8, 24, Math.PI))
  for (let z = -52; z <= 56; z += 8) vault.add(mesh(`Rib_${z}`, rib, M.stoneDark, 0, 22, z))
  root.add(vault)

  const roof = group('part_Roof_And_Spire', { category: 'Roof', note: 'Lead roof and the crossing spire.' })
  // A ridge roof from a 3-sided prism along Z.
  const roofGeo = geo('nd ridge roof', () => {
    const shape = new THREE.Shape([new THREE.Vector2(-7.4, 0), new THREE.Vector2(7.4, 0), new THREE.Vector2(0, 10)])
    const g = new THREE.ExtrudeGeometry(shape, { depth: 116, bevelEnabled: false })
    g.translate(0, 0, -58)
    return g
  })
  roof.add(mesh('Nave_Roof', roofGeo, M.lead, 0, 27.6, 2))
  roof.add(mesh('Spire_Base', box(5, 6, 5), M.lead, 0, 40, 0))
  roof.add(mesh('Spire', geo('nd spire', () => new THREE.ConeGeometry(3, 34, 8)), M.lead, 0, 60, 0))
  root.add(roof)

  const flyers = group('part_Flying_Buttresses', { category: 'Structure', note: 'Flyers carry the vault thrust over the aisles.' })
  const pin = pinnacle()
  for (const s of [-1, 1]) {
    const fb = flyingButtress(s)
    for (let z = -44; z <= 52; z += 12) {
      flyers.add(place(fb, s * 6.4, 0, z))
      flyers.add(place(pin, s * 19, 15.4, z, 0, 0.7))
    }
  }
  root.add(flyers)

  // Interior furnishings go in their own zone file, loaded as the visitor approaches.
  const pew = geo('pew', () => new THREE.BoxGeometry(3.4, 0.9, 0.5))
  for (const s of [-1, 1]) {
    for (let z = -20; z <= 46; z += 1.6) interior.add(mesh(`Pew_${s < 0 ? 'N' : 'S'}_${z.toFixed(1)}`, pew, M.wood, s * 3.6, 0.45, z))
  }
  interior.add(slab('Choir_Screen_N', M.stoneDark, [-5.6, 0, -24], [-1.8, 3, -23.4]))
  interior.add(slab('Choir_Screen_S', M.stoneDark, [1.8, 0, -24], [5.6, 3, -23.4]))
  interior.add(slab('Altar', M.stone, [-1.5, 0, -44], [1.5, 1.1, -42.8]))
  interior.add(place(rose, 0, 17, -55.4, Math.PI, 0.55))
  interior.add(slab('Nave_Floor', M.floor, [-13.8, -0.05, -55.6], [13.8, 0.02, 60]))

  const ground = mesh('Ground', geo('nd ground', () => new THREE.BoxGeometry(220, 0.4, 260)), M.ground, 0, -0.25, 10)
  root.add(ground)

  // Hotspots, views and walk stations.
  root.add(empty('hs_rose_window', 0, 28, 65))
  root.add(empty('hs_portal', 0, 9.5, 65.4))
  root.add(empty('hs_flying_buttress', 15, 18, 20))
  root.add(empty('hs_spire', 0, 62, 0))
  root.add(empty('hs_vault', 0, 21, 16))
  root.add(camera('view_west', [0, 18, 150], [0, 26, 60]))
  root.add(camera('view_aerial', [105, 95, 120], [0, 18, 0]))
  root.add(camera('view_south', [120, 22, 6], [0, 20, 0]))
  root.add(camera('view_nave', [0, 1.7, 56], [0, 9, -10]))
  root.add(camera('view_choir', [0, 14, -12], [0, 6, -50]))
  const stations = [
    ['walk_01_South_East', 42, -18], ['walk_02_South_West', 36, 82], ['walk_03_Parvis', 0, 92],
    ['walk_04_West_Door', 0, 70], ['walk_05_Nave', 0, 38], ['walk_06_Crossing', 0, 2], ['walk_07_Choir', 0, -36],
  ]
  for (const [name, x, z] of stations) root.add(empty(name, x, 0, z))

  // Colliders: hidden in the viewer. Walls are simple boxes with a gap at the west door.
  const walls = new THREE.Group()
  walls.add(slab('c1', M.collider, [-15, 0, -57.2], [-13.6, 4, 58]))
  walls.add(slab('c2', M.collider, [13.6, 0, -57.2], [15, 4, 58]))
  walls.add(slab('c3', M.collider, [-15, 0, -57.2], [15, 4, -55.5]))
  walls.add(slab('c4', M.collider, [-14.2, 0, 57.5], [-2.1, 4, 68.6]))
  walls.add(slab('c5', M.collider, [2.1, 0, 57.5], [14.2, 4, 68.6]))
  for (const s of [-1, 1]) {
    for (let z = -48; z <= 52; z += 8) walls.add(slab(`p${s}${z}`, M.collider, [s * 6.2 - 1, 0, z - 1], [s * 6.2 + 1, 4, z + 1]))
    for (let z = -44; z <= 52; z += 12) walls.add(slab(`b${s}${z}`, M.collider, [s * 19 - 0.9, 0, z - 1.1], [s * 19 + 0.9, 4, z + 1.1]))
  }
  const wallsMesh = mergeCollider('walk_walls', walls)
  const floorMesh = mesh('walk_floor', geo('nd walk floor', () => new THREE.PlaneGeometry(200, 240).rotateX(-Math.PI / 2)), M.collider, 0, 0.02, 10)
  root.add(wallsMesh, floorMesh)

  return {
    slug: 'notre-dame',
    root,
    zones: [{ id: 'interior', object: interior }],
    assets: [rose, gothicPortal(), gargoyle(), pinnacle(), flyingButtress(1)],
  }
}

// ---------- Sagrada Família stand-in ----------

function sagradaFamilia () {
  const root = group('SagradaFamilia_StandIn', { standIn: true })
  const interior = group('part_Furnishings', { category: 'Furnishings', note: 'Interior zone: loaded as the visitor approaches the doors.' })

  const front = group('part_Nativity_Facade', { category: 'Façade', note: 'Three portals under four bell towers.' })
  const nat = nativityPortal()
  front.add(place(nat, 0, 0, 55.2))
  front.add(slab('Facade_Wall_L', M.stone, [-18, 0, 50], [-2.6, 30, 54]))
  front.add(slab('Facade_Wall_R', M.stone, [2.6, 0, 50], [18, 30, 54]))
  front.add(slab('Facade_Over_Door', M.stone, [-2.6, 11, 50], [2.6, 30, 54]))
  root.add(front)

  const towers = group('part_Bell_Towers', { category: 'Tower', note: 'Four bell towers for the Nativity façade, plus the central tower.' })
  const tip = towerTip()
  const tGeo = geo('sf tower', () => paraboloidTowerGeometry(3.4, 98))
  for (const x of [-13.5, -6.5, 6.5, 13.5]) {
    const h = Math.abs(x) > 10 ? 0.9 : 1
    const t = mesh(`Bell_Tower_${x}`, tGeo, M.stone, x, 0, 56)
    t.scale.set(1, h, 1)
    towers.add(t)
    towers.add(place(tip, x, 98 * h - 1, 56, 0, 0.9))
  }
  const central = mesh('Tower_Of_Jesus', geo('sf central', () => paraboloidTowerGeometry(8, 160)), M.stone, 0, 28, -8)
  towers.add(central)
  towers.add(place(tip, 0, 186, -8, 0, 1.6))
  root.add(towers)

  const walls = group('part_Nave_Walls', { category: 'Walls', note: 'Side walls with hyperboloid windows.' })
  const hyp = hyperboloidWindow()
  for (const s of [-1, 1]) {
    walls.add(slab(`Side_Wall_${s < 0 ? 'N' : 'S'}`, M.stone, [s < 0 ? -18 : 17, 0, -50], [s < 0 ? -17 : 18, 30, 50]))
    for (let z = -42; z <= 42; z += 12) {
      walls.add(place(hyp, s * 17.4, 20, z, s * Math.PI / 2, 1.2))
      walls.add(place(hyp, s * 17.4, 10, z + 6, s * Math.PI / 2, 0.9))
    }
  }
  walls.add(slab('Apse_Wall', M.stone, [-18, 0, -51.5], [18, 30, -50]))
  const roofGeo = geo('sf roof', () => {
    const shape = new THREE.Shape([new THREE.Vector2(-18.5, 0), new THREE.Vector2(18.5, 0), new THREE.Vector2(0, 12)])
    const g = new THREE.ExtrudeGeometry(shape, { depth: 104, bevelEnabled: false })
    g.translate(0, 0, -52)
    return g
  })
  walls.add(mesh('Roof', roofGeo, M.stoneDark, 0, 30, 0))
  root.add(walls)

  const forest = group('part_Column_Forest', { category: 'Structure', note: 'Branching columns carry the vault like trees.' })
  const col = branchingColumn()
  for (const x of [-8, 8]) for (let z = -36; z <= 40; z += 12) forest.add(place(col, x, 0, z))
  root.add(forest)

  const canopy = group('part_Canopy', { category: 'Vault', note: 'Hyperboloid vault cells between the branches.' })
  const cell = geo('sf cell', () => new THREE.SphereGeometry(5.2, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6))
  for (const x of [-12, 0, 12]) for (let z = -42; z <= 42; z += 12) {
    const c = mesh(`Canopy_Cell_${x}_${z}`, cell, M.stone, x, 25.5, z)
    c.scale.set(1.1, 0.7, 1.1)
    canopy.add(c)
  }
  canopy.add(mesh('Canopy_Ceiling', box(35, 0.4, 100), M.stone, 0, 29.6, 0))
  root.add(canopy)

  interior.add(slab('Nave_Floor', M.floor, [-17, -0.05, -50], [17, 0.02, 50]))
  const chair = geo('sf chair row', () => new THREE.BoxGeometry(5, 0.8, 0.5))
  for (const s of [-1, 1]) for (let z = -18; z <= 30; z += 1.5) interior.add(mesh(`Chairs_${s < 0 ? 'N' : 'S'}_${z}`, chair, M.wood, s * 3.6, 0.4, z))
  interior.add(slab('Altar', M.stone, [-2, 0, -38], [2, 1.2, -36.6]))
  interior.add(mesh('Baldachin', geo('sf baldachin', () => new THREE.ConeGeometry(3.2, 1.6, 7, 1, true)), M.mosaic, 0, 8, -37))
  const glow = geo('sf glass glow', () => new THREE.PlaneGeometry(4, 12))
  for (const s of [-1, 1]) for (let z = -36; z <= 36; z += 12) {
    const p = mesh(`Window_Glow_${s < 0 ? 'N' : 'S'}_${z}`, glow, s < 0 ? M.glass : M.glassWarm, s * 16.9, 15, z)
    p.rotation.y = -s * Math.PI / 2
    interior.add(p)
  }

  root.add(mesh('Ground', geo('sf ground', () => new THREE.BoxGeometry(220, 0.4, 240)), M.ground, 0, -0.25, 10))

  root.add(empty('hs_nativity', 0, 16, 56))
  root.add(empty('hs_tower_tip', 6.5, 102, 56))
  root.add(empty('hs_column', 8, 15, 4))
  root.add(empty('hs_window', 17.6, 20, -6))
  root.add(empty('hs_central_tower', 0, 150, -8))
  root.add(camera('view_east', [0, 30, 160], [0, 40, 50]))
  root.add(camera('view_aerial', [130, 140, 150], [0, 40, 0]))
  root.add(camera('view_side', [140, 30, 0], [0, 40, 0]))
  root.add(camera('view_nave', [0, 1.7, 46], [0, 14, -10]))
  root.add(camera('view_canopy', [0, 2, 4], [0, 26, 3.5]))
  const stations = [
    ['walk_01_South_East', 44, -14], ['walk_02_South_West', 40, 78], ['walk_03_Plaza', 0, 82],
    ['walk_04_Portal', 0, 62], ['walk_05_Nave', 0, 30], ['walk_06_Crossing', 0, 0], ['walk_07_Apse', 0, -30],
  ]
  for (const [name, x, z] of stations) root.add(empty(name, x, 0, z))

  const cols = new THREE.Group()
  cols.add(slab('w1', M.collider, [-18.2, 0, -52], [-16.8, 4, 54]))
  cols.add(slab('w2', M.collider, [16.8, 0, -52], [18.2, 4, 54]))
  cols.add(slab('w3', M.collider, [-18.2, 0, -52], [18.2, 4, -49.8]))
  cols.add(slab('w4', M.collider, [-18.2, 0, 49.8], [-2.5, 4, 59.6]))
  cols.add(slab('w5', M.collider, [2.5, 0, 49.8], [18.2, 4, 59.6]))
  for (const x of [-8, 8]) for (let z = -36; z <= 40; z += 12) cols.add(slab(`k${x}${z}`, M.collider, [x - 1.4, 0, z - 1.4], [x + 1.4, 4, z + 1.4]))
  root.add(mergeCollider('walk_walls', cols))
  root.add(mesh('walk_floor', geo('sf walk floor', () => new THREE.PlaneGeometry(200, 220).rotateX(-Math.PI / 2)), M.collider, 0, 0.02, 10))

  return {
    slug: 'sagrada-familia',
    root,
    zones: [{ id: 'interior', object: interior }],
    assets: [col, nat, towerTip(), hyp],
  }
}

// Colliders become one mesh each, so the viewer can ray-test them cheaply.
function mergeCollider (name, holder) {
  holder.updateMatrixWorld(true)
  const parts = []
  holder.traverse(o => {
    if (!o.isMesh) return
    const g = o.geometry.clone().toNonIndexed()
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    g.applyMatrix4(o.matrixWorld)
    parts.push(g.getAttribute('position').array)
  })
  const total = parts.reduce((n, a) => n + a.length, 0)
  const positions = new Float32Array(total)
  let at = 0
  for (const a of parts) { positions.set(a, at); at += a.length }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.computeVertexNormals()
  return mesh(name, merged, M.collider)
}

async function exportGlb (object, file) {
  const scene = new THREE.Scene()
  scene.name = 'Scene'
  scene.add(object)
  scene.updateMatrixWorld(true)
  const exporter = new GLTFExporter()
  const result = await exporter.parseAsync(scene, { binary: true, onlyVisible: false })
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, Buffer.from(result))
  return result.byteLength
}

const slugFile = name => name.replace(/^asset_/, '').toLowerCase().replace(/_/g, '-')

for (const build of [notreDame, sagradaFamilia]) {
  const { slug, root, zones, assets } = build()
  const dir = join(outRoot, slug)
  const size = await exportGlb(root, join(dir, 'building.glb'))
  console.log(`${slug}/building.glb  ${(size / 1024).toFixed(0)} KB`)
  for (const zone of zones) {
    const zsize = await exportGlb(zone.object, join(dir, `zone-${zone.id}.glb`))
    console.log(`${slug}/zone-${zone.id}.glb  ${(zsize / 1024).toFixed(0)} KB`)
  }
  for (const asset of assets) {
    // The library copy sits at the origin with no placement transform.
    const alone = asset.clone()
    alone.position.set(0, 0, 0)
    alone.rotation.set(0, 0, 0)
    alone.scale.set(1, 1, 1)
    const asize = await exportGlb(alone, join(dir, 'assets', `${slugFile(asset.name)}.glb`))
    console.log(`${slug}/assets/${slugFile(asset.name)}.glb  ${(asize / 1024).toFixed(0)} KB`)
  }
}

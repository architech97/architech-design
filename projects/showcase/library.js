// Asset library: a grid of the elements a building is made of, each opening alone in its own small
// 3D viewer with clay and wireframe modes, a movable light, its numbers, its credit, its render and a
// button that flies the main viewer to where it sits in the building.

import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { loadGlb, patchMaterial } from './shared.js'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  for (const child of children) if (child != null) node.append(child)
  return node
}
const kb = bytes => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

export class AssetLibrary {
  constructor (container, config, stats, base, viewer) {
    this.container = container
    this.config = config
    this.stats = stats
    this.base = base
    this.viewer = viewer
    this.assets = config.assets ?? []
    if (!container) return
    this.renderGrid()
    this.dialog = el('dialog', { className: 'sc-asset-dialog' })
    this.dialog.setAttribute('aria-labelledby', 'sc-asset-title')
    this.dialog.addEventListener('close', () => this.teardown())
    this.dialog.addEventListener('click', e => { if (e.target === this.dialog) this.dialog.close() })
    document.body.append(this.dialog)
  }

  renderGrid () {
    const grid = el('ul', { className: 'sc-asset-grid' })
    for (const asset of this.assets) {
      const thumb = asset.thumb
        ? el('img', { src: this.base + asset.thumb, alt: '', loading: 'lazy', decoding: 'async' })
        : el('span', { className: 'sc-asset-mark' }, asset.label.split(' ').map(w => w[0]).join('').slice(0, 2))
      const button = el('button', { type: 'button', className: 'sc-asset-tile' },
        thumb,
        el('span', { className: 'sc-asset-name' }, asset.label),
        el('span', { className: 'sc-asset-meta' }, [asset.category, this.stats?.assets?.[asset.id] ? kb(this.stats.assets[asset.id].full.bytes) : null].filter(Boolean).join(' · ')))
      button.addEventListener('click', () => this.open(asset.id))
      grid.append(el('li', {}, button))
    }
    this.container.replaceChildren(grid)
  }

  open (id) {
    const asset = this.assets.find(a => a.id === id)
    if (!asset || !this.dialog) return
    this.teardown()
    this.current = asset
    const stats = this.stats?.assets?.[asset.id]
    const credit = asset.credit === 'own' || !asset.credit
      ? 'Modelled by ArchiTECH Design'
      : `${asset.credit.source}${asset.credit.licence ? `, ${asset.credit.licence}` : ''}`
    const canvas = el('canvas', { className: 'sc-asset-canvas' })
    canvas.setAttribute('aria-label', `${asset.label}: 3D view. Drag to turn, scroll or pinch to zoom.`)
    const status = el('p', { className: 'sc-status' }, 'Loading…')
    status.setAttribute('role', 'status')
    const stage = el('div', { className: 'sc-asset-stage' }, canvas, status)

    const modes = ['Realistic', 'Clay', 'Wireframe'].map(label => {
      const b = el('button', { type: 'button' }, label)
      b.setAttribute('aria-pressed', String(label === 'Realistic'))
      b.addEventListener('click', () => { this.setMode(label.toLowerCase()); modes.forEach(m => m.setAttribute('aria-pressed', String(m === b))) })
      return b
    })
    const light = el('input', { type: 'range', min: 0, max: 360, step: 1, value: 45 })
    light.setAttribute('aria-label', 'Turn the light around the element')
    light.addEventListener('input', () => this.setLight(+light.value))
    const spin = el('button', { type: 'button' }, reduceMotion ? 'Turntable' : 'Stop turning')
    spin.setAttribute('aria-pressed', String(!reduceMotion))
    spin.addEventListener('click', () => {
      this.controls.autoRotate = !this.controls.autoRotate
      spin.setAttribute('aria-pressed', String(this.controls.autoRotate))
      spin.textContent = this.controls.autoRotate ? 'Stop turning' : 'Turntable'
    })

    const statLine = el('dl', { className: 'sc-asset-stats' })
    const statRow = (k, v) => statLine.append(el('div', {}, el('dt', {}, k), el('dd', {}, v)))
    if (stats) {
      statRow('Triangles', stats.full.triangles.toLocaleString('en-IN'))
      statRow('Size', stats.size.map(n => `${n} m`).join(' × '))
      statRow('Download', kb(stats.full.bytes))
      if (stats.textures) statRow('Textures', String(stats.textures))
    }

    const inPlace = el('button', { type: 'button', className: 'sc-primary' }, 'See it in place')
    inPlace.addEventListener('click', () => this.showInPlace(asset))
    const close = el('button', { type: 'button', className: 'sc-close' }, 'Close')
    close.addEventListener('click', () => this.dialog.close())

    const render = asset.render
      ? el('figure', { className: 'sc-asset-render' }, el('img', { src: this.base + asset.render, alt: asset.renderAlt ?? `${asset.label}, final render`, loading: 'lazy' }), el('figcaption', {}, 'The final render'))
      : el('p', { className: 'sc-asset-render sc-empty' }, 'The close-up render goes here once it is ready.')

    this.dialog.replaceChildren(el('div', { className: 'sc-asset-layout' },
      stage,
      el('div', { className: 'sc-asset-info' },
        el('p', { className: 'sc-kicker' }, [asset.category, this.config.title].filter(Boolean).join(' · ')),
        el('h3', { id: 'sc-asset-title' }, asset.label),
        asset.note ? el('p', {}, asset.note) : null,
        el('div', { className: 'sc-asset-tools' }, ...modes),
        el('label', { className: 'sc-asset-light' }, 'Light', light),
        el('div', { className: 'sc-asset-tools' }, spin, inPlace),
        statLine,
        render,
        el('p', { className: 'sc-credit' }, credit)),
      close))
    if (!this.dialog.open) this.dialog.showModal()
    this.viewer.setHash(`asset-${asset.id}`)
    this.start(asset, canvas, stage, status).catch(error => {
      console.error(error)
      status.textContent = 'This element could not load here.'
    })
  }

  async start (asset, canvas, stage, status) {
    let renderer
    try {
      renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    } catch {
      status.textContent = 'This browser cannot show 3D.'
      return
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    const scene = this.scene = new THREE.Scene()
    scene.background = new THREE.Color(0xefe9df)
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.sun = new THREE.DirectionalLight(0xfff1de, 2.2)
    scene.add(this.sun, new THREE.HemisphereLight(0xf3eee6, 0x6b5f52, 0.35))
    const camera = this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000)
    const controls = this.controls = new OrbitControls(camera, canvas)
    controls.enableDamping = true
    controls.autoRotate = !reduceMotion
    controls.autoRotateSpeed = 1.2

    const gltf = await loadGlb(this.base + asset.file)
    if (this.current !== asset) return
    const object = this.object = gltf.scene
    object.traverse(o => { if (o.isMesh) { [].concat(o.material).forEach(patchMaterial); o.userData.scOriginal = o.material } })
    // Centre it and stand it on the floor disc.
    const box = new THREE.Box3().setFromObject(object)
    const centre = box.getCenter(new THREE.Vector3())
    object.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z))
    scene.add(object)
    const sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere())
    this.radius = sphere.radius
    const disc = new THREE.Mesh(new THREE.CircleGeometry(sphere.radius * 1.4, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe2dbcf, roughness: 1 }))
    disc.position.y = -0.002
    scene.add(disc)
    controls.target.copy(sphere.center)
    camera.position.copy(sphere.center).add(new THREE.Vector3(0.9, 0.5, 1.4).normalize().multiplyScalar(sphere.radius * 2.6))
    controls.minDistance = sphere.radius * 0.6
    controls.maxDistance = sphere.radius * 6
    this.setLight(45)
    status.textContent = ''

    const resize = () => {
      const w = stage.clientWidth; const h = stage.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    this.observer = new ResizeObserver(resize)
    this.observer.observe(stage)
    resize()
    const frame = () => {
      if (!this.renderer) return
      controls.update()
      renderer.render(scene, camera)
      this.raf = requestAnimationFrame(frame)
    }
    frame()
  }

  setLight (degrees) {
    if (!this.sun) return
    const a = THREE.MathUtils.degToRad(degrees)
    const r = (this.radius ?? 5) * 4
    this.sun.position.set(Math.cos(a) * r, r * 0.9, Math.sin(a) * r)
  }

  setMode (mode) {
    if (!this.object) return
    this.clay ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.92 }))
    this.wire ??= new THREE.MeshBasicMaterial({ color: 0x2a2420, wireframe: true })
    this.object.traverse(o => {
      if (o.isMesh) o.material = mode === 'clay' ? this.clay : mode === 'wireframe' ? this.wire : o.userData.scOriginal
    })
  }

  async showInPlace (asset) {
    this.dialog.close()
    const v = this.viewer
    v.section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    await v.load()
    if (!v.index) return
    const node = v.index.assetNodes.get(asset.node)
    if (!node) { v.say('This element is not placed in the loaded model yet.'); return }
    await v.flyToObject(node)
    v.openCard({ kind: 'asset', key: asset.node, object: node })
  }

  teardown () {
    cancelAnimationFrame(this.raf)
    this.observer?.disconnect()
    if (this.object) {
      this.object.traverse(o => {
        if (!o.isMesh) return
        o.geometry.dispose()
        for (const m of [].concat(o.userData.scOriginal ?? o.material)) {
          for (const key of Object.keys(m)) if (m[key]?.isTexture) m[key].dispose()
          m.dispose()
        }
      })
    }
    this.scene?.environment?.dispose()
    this.renderer?.dispose()
    this.renderer = null
    this.scene = null
    this.object = null
    this.current = null
    if (this.viewer && location.hash.startsWith('#asset-')) this.viewer.setHash('')
  }
}

// The showcase viewer: one component for every model page. A page marks its viewer with
// <section data-showcase="model/model.json"> and everything else is read from that file
// and from the names inside the GLB (see model-index.js).

import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { indexModel, elementFor, explodeOffsets, prettify } from './model-index.js'
import { WalkMode } from './walk.js'
import { AssetLibrary } from './library.js'
import { loadGlb, patchMaterial, pocheUniform } from './shared.js'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const lowPower = matchMedia('(max-width: 860px)').matches || matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const mb = bytes => `${(bytes / 1048576).toFixed(bytes < 1048576 ? 2 : 1)} MB`
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  for (const child of children) if (child != null) node.append(child)
  return node
}

class Viewer {
  constructor (section, config, stats, base) {
    this.section = section
    this.config = config
    this.stats = stats
    this.base = base
    this.mode = 'realistic'
    this.cut = { on: false, axis: 'along', value: 0.5 }
    this.explode = 0
    this.isolated = null
    this.zones = new Map()
    this.needsRender = true
    this.animations = new Set()
    this.lastView = null
    this.buildDom()
  }

  // ---------- DOM ----------
  buildDom () {
    const s = this.section
    this.stage = s.querySelector('.sc-stage')
    this.poster = s.querySelector('.sc-poster')
    this.canvas = el('canvas', { className: 'sc-canvas', tabIndex: 0 })
    this.canvas.setAttribute('aria-label', `${this.config.title}: interactive 3D model. Drag to turn, scroll or pinch to zoom.`)
    this.hotspotLayer = el('div', { className: 'sc-hotspots' })
    this.caption = el('p', { className: 'sc-caption', hidden: true })
    this.caption.setAttribute('aria-live', 'polite')
    this.status = el('p', { className: 'sc-status' })
    this.status.setAttribute('role', 'status')
    this.card = el('div', { className: 'sc-card', hidden: true })
    this.fade = el('div', { className: 'sc-fade' })
    this.compare = el('div', { className: 'sc-compare', hidden: true })
    const size = (lowPower ? this.stats?.building?.lite?.bytes : this.stats?.building?.full?.bytes) ?? 0
    this.loadButton = el('button', { type: 'button', className: 'sc-load' }, `Load the 3D model${size ? ` (${mb(size)})` : ''}`)
    this.loadButton.addEventListener('click', () => this.load())
    this.stage.append(this.canvas, this.hotspotLayer, this.compare, this.fade, this.caption, this.card, this.status, this.loadButton)

    this.toolbar = el('div', { className: 'sc-toolbar', hidden: true })
    this.toolbar.setAttribute('role', 'toolbar')
    this.toolbar.setAttribute('aria-label', '3D model controls')
    s.querySelector('.sc-controls').append(this.toolbar)
    this.elementsPanel = el('aside', { className: 'sc-elements', hidden: true })
    this.elementsPanel.setAttribute('aria-label', 'Parts of the model')
    s.querySelector('.sc-controls').append(this.elementsPanel)
  }

  say (text) { this.status.textContent = text }

  buildToolbar () {
    const t = this.toolbar
    t.replaceChildren()
    const group = (label, ...items) => {
      const g = el('div', { className: 'sc-group' }, el('span', { className: 'sc-group-label' }, label), ...items)
      return g
    }
    const button = (label, onClick, extra = {}) => {
      const b = el('button', { type: 'button', ...extra }, label)
      b.addEventListener('click', onClick)
      return b
    }

    this.viewButtons = this.index.views.map(v => button(v.label, () => this.flyToView(v.id)))
    t.append(group('Views', ...this.viewButtons))

    this.tourButton = button('Play the tour', () => this.toggleTour())
    this.walkButton = button('Walk inside', () => this.walk.toggle(), { className: 'sc-primary' })
    t.append(group('Explore', this.tourButton, this.walkButton))

    const cutToggle = button('Section cut', () => this.setCut(!this.cut.on))
    cutToggle.setAttribute('aria-pressed', 'false')
    const axis = button('Along the nave', () => { this.cut.axis = this.cut.axis === 'along' ? 'across' : 'along'; axis.textContent = this.cut.axis === 'along' ? 'Along the nave' : 'Across the nave'; this.applyCut() })
    const cutRange = el('input', { type: 'range', min: 0, max: 1, step: 0.001, value: this.cut.value })
    cutRange.setAttribute('aria-label', 'Position of the section cut')
    cutRange.addEventListener('input', () => { this.cut.value = +cutRange.value; if (!this.cut.on) this.setCut(true); this.applyCut() })
    this.cutControls = { cutToggle, axis, cutRange }
    t.append(group('Cut', cutToggle, axis, cutRange))

    const explodeRange = el('input', { type: 'range', min: 0, max: 1, step: 0.001, value: 0 })
    explodeRange.setAttribute('aria-label', 'Exploded view')
    explodeRange.addEventListener('input', () => this.setExplode(+explodeRange.value))
    this.explodeRange = explodeRange
    t.append(group('Explode', explodeRange))

    this.modeButtons = ['realistic', 'clay', 'wireframe'].map(mode => {
      const b = button(mode === 'realistic' ? 'Realistic' : mode === 'clay' ? 'Clay' : 'Wireframe', () => this.setMode(mode))
      b.setAttribute('aria-pressed', String(mode === this.mode))
      b.dataset.mode = mode
      return b
    })
    t.append(group('Look', ...this.modeButtons))

    this.compareButton = button('Compare with render', () => this.toggleCompare(), { hidden: true })
    const elements = button('Parts', () => { this.elementsPanel.hidden = !this.elementsPanel.hidden; elements.setAttribute('aria-expanded', String(!this.elementsPanel.hidden)) })
    elements.setAttribute('aria-expanded', 'false')
    const full = button('Full screen', () => this.toggleFullscreen())
    const share = button('Copy link to this view', () => this.copyLink(share))
    t.append(group('More', this.compareButton, elements, full, share))
    this.toolbar.hidden = false
  }

  buildElementsPanel () {
    const p = this.elementsPanel
    p.replaceChildren(el('p', { className: 'sc-panel-title' }, 'Parts of the model'))
    const list = el('ul')
    for (const part of this.index.parts) {
      const box = el('input', { type: 'checkbox', checked: part.object.visible })
      box.addEventListener('change', () => { part.object.visible = box.checked; this.needsRender = true })
      const isolate = el('button', { type: 'button', className: 'sc-link' }, 'Isolate')
      isolate.addEventListener('click', () => this.isolate(part.object))
      const label = el('label', {}, box, ` ${part.label}`)
      list.append(el('li', {}, label, isolate))
    }
    const all = el('button', { type: 'button', className: 'sc-link' }, 'Show everything')
    all.addEventListener('click', () => {
      this.isolate(null)
      for (const part of this.index.parts) part.object.visible = true
      for (const input of list.querySelectorAll('input')) input.checked = true
      this.needsRender = true
    })
    p.append(list, all)
  }

  // ---------- Loading ----------
  async load () {
    if (this.loading) return this.loading
    this.loadButton.hidden = true
    this.say('Loading the model…')
    this.loading = this.start().catch(error => {
      console.error(error)
      this.say('The 3D model could not load here. The renders below show the same building.')
      this.loadButton.hidden = false
    })
    return this.loading
  }

  async start () {
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !lowPower, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lowPower ? 1.5 : 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.localClippingEnabled = false

    const scene = this.scene = new THREE.Scene()
    scene.background = new THREE.Color(0xe9e2d6)
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    const sun = new THREE.DirectionalLight(0xfff1de, 1.6)
    sun.position.set(-60, 120, 80)
    scene.add(sun, new THREE.HemisphereLight(0xf3eee6, 0x6b5f52, 0.5))

    const camera = this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 4000)
    const controls = this.controls = new OrbitControls(camera, this.canvas)
    controls.enableDamping = !reduceMotion
    controls.dampingFactor = 0.08
    controls.addEventListener('change', () => { this.needsRender = true })
    controls.addEventListener('start', () => { this.stopTour(); this.hideCompare() })

    const file = this.base + (lowPower ? this.config.files.lite : this.config.files.full)
    const gltf = await loadGlb(file, e => { if (e.total) this.say(`Loading the model… ${Math.round((e.loaded / e.total) * 100)}%`) })
    this.root = gltf.scene
    scene.add(this.root)
    this.prepare(this.root)
    this.reindex()

    const size = this.index.bounds.getSize(new THREE.Vector3())
    const radius = size.length() / 2
    camera.near = Math.max(0.05, radius / 2000)
    camera.far = radius * 20
    controls.maxDistance = radius * 4
    controls.minDistance = 0.5
    camera.updateProjectionMatrix()

    this.raycaster = new THREE.Raycaster()
    this.buildToolbar()
    this.buildElementsPanel()
    this.buildHotspots()
    this.walk = new WalkMode(this)
    this.poster?.classList.add('sc-hidden')
    this.section.classList.add('sc-ready')
    this.say('')
    this.resize()
    new ResizeObserver(() => this.resize()).observe(this.stage)
    this.bindPointer()

    const first = this.index.views[0]
    if (first) this.flyToView(first.id, true)
    else this.frameAll()
    this.loop()
    this.applyHash()
    // Desktop fetches the interior in the background once the outside has drawn.
    if (!lowPower) setTimeout(() => this.loadAllZones(), 1500)
  }

  prepare (object) {
    object.traverse(o => {
      if (!o.isMesh) return
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      mats.forEach(patchMaterial)
      o.userData.scOriginal = o.material
    })
    if (this.mode !== 'realistic') this.applyMode()
  }

  reindex () {
    const previous = this.index
    this.index = indexModel(this.root, this.config)
    this.offsets = explodeOffsets(this.index.parts, previous?.bounds ?? this.index.bounds)
    this.basePositions = this.index.parts.map(p => p.object.userData.scBase ?? (p.object.userData.scBase = p.object.position.clone()))
    if (this.explode) this.setExplode(this.explode)
    if (this.cut.on) this.applyCut()
    if (previous) this.buildElementsPanel()
    this.needsRender = true
  }

  async loadZone (zone) {
    if (this.zones.has(zone.id)) return this.zones.get(zone.id).promise
    const entry = { object: null, promise: null }
    this.zones.set(zone.id, entry)
    entry.promise = loadGlb(this.base + (lowPower ? zone.lite : zone.full)).then(gltf => {
      if (this.zones.get(zone.id) !== entry) return
      entry.object = gltf.scene
      entry.object.name = `Zone_${zone.id}`
      this.root.add(entry.object)
      this.prepare(entry.object)
      this.reindex()
    }).catch(error => { console.error(error); this.zones.delete(zone.id) })
    return entry.promise
  }

  unloadZone (zone) {
    const entry = this.zones.get(zone.id)
    if (!entry?.object) return
    this.zones.delete(zone.id)
    this.root.remove(entry.object)
    entry.object.traverse(o => {
      if (o.isMesh) {
        o.geometry.dispose()
        for (const m of [].concat(o.userData.scOriginal ?? o.material)) m.dispose?.()
      }
    })
    this.reindex()
  }

  loadAllZones () { return Promise.all((this.config.zones ?? []).map(z => this.loadZone(z))) }

  // Phones keep only the zones near the visitor.
  updateZones (position) {
    for (const zone of this.config.zones ?? []) {
      const box = new THREE.Box3(new THREE.Vector3(...zone.box.slice(0, 3)), new THREE.Vector3(...zone.box.slice(3)))
      const d = box.distanceToPoint(position)
      if (d < 20) this.loadZone(zone)
      else if (lowPower && d > 45 && !this.cut.on && !this.explode) this.unloadZone(zone)
    }
  }

  // ---------- Render loop ----------
  resize () {
    const { clientWidth: w, clientHeight: h } = this.stage
    if (!w || !h || !this.renderer) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.needsRender = true
  }

  loop () {
    let last = performance.now()
    let lastOcclusion = 0
    const frame = now => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      for (const step of [...this.animations]) if (step(now) === false) this.animations.delete(step)
      if (this.walk.active) this.walk.update(dt)
      else if (this.controls.update()) this.needsRender = true
      if (this.animations.size || this.walk.active) this.needsRender = true
      if (this.needsRender && this.visible !== false) {
        this.renderer.render(this.scene, this.camera)
        this.placeHotspots(now - lastOcclusion > 250 && (lastOcclusion = now))
        this.needsRender = false
      }
      requestAnimationFrame(frame)
    }
    new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; this.needsRender = true }).observe(this.stage)
    requestAnimationFrame(frame)
  }

  // ---------- Camera moves ----------
  flyTo (position, target, duration = 1600) {
    this.controls.enabled = !this.walk?.active
    const fromP = this.camera.position.clone()
    const fromT = this.controls.target.clone()
    if (reduceMotion || duration === 0) {
      this.camera.position.copy(position)
      this.controls.target.copy(target)
      this.camera.lookAt(target)
      this.needsRender = true
      return Promise.resolve()
    }
    return new Promise(resolve => {
      const start = performance.now()
      const step = now => {
        const t = Math.min(1, (now - start) / duration)
        const k = ease(t)
        this.camera.position.lerpVectors(fromP, position, k)
        this.controls.target.lerpVectors(fromT, target, k)
        this.camera.lookAt(this.controls.target)
        if (t >= 1) { resolve(); return false }
      }
      this.animations.add(step)
    })
  }

  viewPose (view) {
    const cam = view.camera
    const position = cam.getWorldPosition(new THREE.Vector3())
    const target = cam.userData?.target ? new THREE.Vector3(...cam.userData.target) : null
    if (target) return { position, target }
    const dir = cam.getWorldDirection(new THREE.Vector3())
    const centre = this.index.bounds.getCenter(new THREE.Vector3())
    const distance = Math.max(8, centre.clone().sub(position).dot(dir))
    return { position, target: position.clone().addScaledVector(dir, distance) }
  }

  flyToView (id, instant = false) {
    const view = this.index.views.find(v => v.id === id)
    if (!view) return
    if (this.walk?.active) this.walk.exit(false)
    const { position, target } = this.viewPose(view)
    this.lastView = id
    this.viewButtons?.forEach((b, i) => b.setAttribute('aria-current', String(this.index.views[i].id === id)))
    this.updateCompareButton()
    this.setHash(`view-${id}`)
    return this.flyTo(position, target, instant ? 0 : 1600)
  }

  frameAll () {
    const sphere = this.index.bounds.getBoundingSphere(new THREE.Sphere())
    const position = sphere.center.clone().add(new THREE.Vector3(0.9, 0.45, 1).normalize().multiplyScalar(sphere.radius * 2.1))
    return this.flyTo(position, sphere.center, 0)
  }

  flyToObject (object, distance) {
    if (this.walk?.active) this.walk.exit(false)
    const box = new THREE.Box3().setFromObject(object)
    const centre = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3()).length()
    const away = this.camera.position.clone().sub(centre).normalize()
    if (Math.abs(away.y) > 0.8) away.set(0.6, 0.3, 0.75).normalize()
    const position = centre.clone().addScaledVector(away, distance ?? Math.max(6, size * 1.6))
    this.lastView = null
    this.updateCompareButton()
    return this.flyTo(position, centre)
  }

  // ---------- Tour ----------
  toggleTour () { this.touring ? this.stopTour() : this.playTour() }
  async playTour () {
    const steps = this.config.tour ?? []
    if (!steps.length) return
    if (this.walk.active) this.walk.exit(false)
    this.touring = true
    this.tourButton.textContent = 'Stop the tour'
    for (const step of steps) {
      if (!this.touring) break
      this.showCaption(step.caption)
      await this.flyToView(step.view)
      await new Promise(r => setTimeout(r, reduceMotion ? 5000 : 3200))
    }
    this.stopTour()
  }
  stopTour () {
    if (!this.touring) return
    this.touring = false
    this.tourButton.textContent = 'Play the tour'
    this.showCaption('')
  }
  showCaption (text) {
    this.caption.textContent = text || ''
    this.caption.hidden = !text
  }

  // ---------- Section cut ----------
  setCut (on) {
    this.cut.on = on
    this.cutControls.cutToggle.setAttribute('aria-pressed', String(on))
    if (on) this.loadAllZones()
    this.applyCut()
  }
  applyCut () {
    const b = this.index.bounds
    if (!this.cut.on) {
      this.renderer.clippingPlanes = []
      pocheUniform.value = 0
      this.needsRender = true
      return
    }
    // "Along" cuts a long section (plane across x); "across" cuts a cross-section (plane across z).
    const along = this.cut.axis === 'along'
    const min = along ? b.min.x : b.min.z
    const max = along ? b.max.x : b.max.z
    const at = min + (max - min) * this.cut.value
    const normal = along ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1)
    this.plane ??= new THREE.Plane()
    this.plane.set(normal, at)
    this.renderer.clippingPlanes = [this.plane]
    pocheUniform.value = 1
    this.needsRender = true
  }

  // ---------- Exploded view ----------
  setExplode (amount) {
    this.explode = amount
    if (amount > 0) this.loadAllZones()
    const v = new THREE.Vector3()
    this.index.parts.forEach((part, i) => {
      const base = this.basePositions[i]
      const parent = part.object.parent
      const offset = this.offsets[i] ?? v.set(0, 0, 0)
      // Offsets are in world space; convert to the parent's space before moving the part.
      const worldBase = parent.localToWorld(base.clone())
      const target = parent.worldToLocal(worldBase.addScaledVector(offset, amount))
      part.object.position.copy(target)
    })
    this.root.updateMatrixWorld(true)
    this.needsRender = true
  }

  // ---------- Display modes and isolation ----------
  setMode (mode) {
    this.mode = mode
    this.modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
    this.applyMode()
  }
  applyMode () {
    this.clay ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.92 }))
    this.wire ??= new THREE.MeshBasicMaterial({ color: 0x2a2420, wireframe: true })
    this.ghost ??= new THREE.MeshBasicMaterial({ color: 0x8a8178, transparent: true, opacity: 0.08, depthWrite: false })
    const isolated = this.isolated
    this.root.traverse(o => {
      if (!o.isMesh || !o.userData.scOriginal) return
      let inside = true
      if (isolated) { inside = false; for (let p = o; p; p = p.parent) if (p === isolated) { inside = true; break } }
      o.material = !inside ? this.ghost : this.mode === 'clay' ? this.clay : this.mode === 'wireframe' ? this.wire : o.userData.scOriginal
    })
    this.needsRender = true
  }
  isolate (object) {
    this.isolated = object
    this.applyMode()
    if (object) this.flyToObject(object)
  }

  // ---------- Picking and element cards ----------
  bindPointer () {
    let down = null
    this.canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() } })
    this.canvas.addEventListener('pointerup', e => {
      if (!down || this.walk.active) return
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
      if (moved < 6 && performance.now() - down.t < 400) this.pick(e)
      down = null
    })
    this.canvas.addEventListener('keydown', e => { if (e.key === 'Escape') this.closeCard() })
  }

  rayFrom (event) {
    const r = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    return this.raycaster
  }

  visibleHit (hits) {
    const plane = this.cut.on ? this.plane : null
    return hits.find(h => {
      if (h.object.material === this.ghost) return false
      for (let p = h.object; p; p = p.parent) if (!p.visible) return false
      return !plane || plane.distanceToPoint(h.point) >= 0
    })
  }

  pick (event) {
    const hit = this.visibleHit(this.rayFrom(event).intersectObjects(this.index.meshes, false))
    if (!hit) return this.closeCard()
    const found = elementFor(hit.object)
    if (!found) return this.closeCard()
    this.openCard(found)
  }

  openCard (found) {
    const { kind, object } = found
    const data = object.userData ?? {}
    let title = prettify(object.name)
    let note = data.note ?? ''
    let asset = null
    if (kind === 'asset') {
      asset = (this.config.assets ?? []).find(a => a.node === found.key) ?? null
      if (asset) { title = asset.label; note = asset.note ?? note }
    } else if (kind === 'part') {
      const part = this.index.parts.find(p => p.object === object)
      if (part) { title = part.label; note = part.note }
    }
    const facts = [data.category, data.material].filter(Boolean).join(' · ')
    const actions = el('div', { className: 'sc-card-actions' })
    const isolateBtn = el('button', { type: 'button' }, this.isolated === object ? 'Show everything' : 'Isolate')
    isolateBtn.addEventListener('click', () => { this.isolate(this.isolated === object ? null : object); this.closeCard() })
    actions.append(isolateBtn)
    if (asset) {
      const open = el('button', { type: 'button', className: 'sc-primary' }, 'See it on its own')
      open.addEventListener('click', () => { this.closeCard(); this.library?.open(asset.id) })
      actions.append(open)
    }
    const close = el('button', { type: 'button', className: 'sc-close' }, 'Close')
    close.setAttribute('aria-label', 'Close the card')
    close.addEventListener('click', () => this.closeCard())
    this.card.replaceChildren(
      el('p', { className: 'sc-card-title' }, title),
      facts ? el('p', { className: 'sc-card-facts' }, facts) : null,
      note ? el('p', {}, note) : null,
      actions, close
    )
    this.card.hidden = false
  }
  closeCard () { this.card.hidden = true }

  // ---------- Hotspots ----------
  buildHotspots () {
    this.hotspotLayer.replaceChildren()
    this.hotspotEls = this.index.hotspots.map((h, i) => {
      const b = el('button', { type: 'button', className: 'sc-hotspot' }, String(i + 1))
      b.setAttribute('aria-label', h.label)
      b.title = h.label
      b.addEventListener('click', () => this.openHotspot(h))
      this.hotspotLayer.append(b)
      return b
    })
  }

  openHotspot (h) {
    const fly = el('button', { type: 'button', className: 'sc-primary' }, 'Fly there')
    fly.addEventListener('click', () => this.flyToPoint(h.position))
    const actions = el('div', { className: 'sc-card-actions' }, fly)
    if (h.asset) {
      const own = el('button', { type: 'button' }, 'See it on its own')
      own.addEventListener('click', () => { this.closeCard(); this.library?.open(h.asset) })
      actions.append(own)
    }
    const close = el('button', { type: 'button', className: 'sc-close' }, 'Close')
    close.addEventListener('click', () => this.closeCard())
    this.card.replaceChildren(el('p', { className: 'sc-card-title' }, h.label), h.text ? el('p', {}, h.text) : null, actions, close)
    this.card.hidden = false
  }

  flyToPoint (point, distance = 14) {
    if (this.walk?.active) this.walk.exit(false)
    const away = this.camera.position.clone().sub(point).normalize()
    if (away.y < 0.05) away.y = 0.15
    away.normalize()
    this.lastView = null
    this.updateCompareButton()
    return this.flyTo(point.clone().addScaledVector(away, distance), point.clone())
  }

  placeHotspots (checkOcclusion) {
    if (!this.hotspotEls) return
    const { clientWidth: w, clientHeight: h } = this.stage
    const v = new THREE.Vector3()
    this.index.hotspots.forEach((spot, i) => {
      const b = this.hotspotEls[i]
      v.copy(spot.position).project(this.camera)
      let show = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05
      if (show && this.cut.on && this.plane.distanceToPoint(spot.position) < 0) show = false
      if (show && checkOcclusion) {
        const from = this.camera.position
        const dir = spot.position.clone().sub(from)
        const dist = dir.length()
        this.raycaster.set(from, dir.normalize())
        this.raycaster.far = dist - 0.8
        const hit = this.visibleHit(this.raycaster.intersectObjects(this.index.meshes, false))
        this.raycaster.far = Infinity
        b.dataset.hidden = hit ? 'true' : 'false'
      }
      if (b.dataset.hidden === 'true') show = false
      b.hidden = !show
      if (show) b.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`
    })
  }

  // ---------- Model and render side by side ----------
  updateCompareButton () {
    if (!this.compareButton) return
    const render = (this.config.renders ?? []).find(r => r.view && r.view === this.lastView)
    this.compareButton.hidden = !render
    if (!render) this.hideCompare()
  }
  toggleCompare () {
    if (!this.compare.hidden) return this.hideCompare()
    const render = (this.config.renders ?? []).find(r => r.view === this.lastView)
    if (!render) return
    const img = el('img', { src: this.base + render.src, alt: render.alt ?? '' })
    const range = el('input', { type: 'range', min: 0, max: 1, step: 0.01, value: 1 })
    range.setAttribute('aria-label', 'Fade between the live model and the final render')
    range.addEventListener('input', () => { img.style.opacity = range.value })
    this.compare.replaceChildren(img, el('label', { className: 'sc-compare-label' }, 'Model', range, 'Render'))
    this.compare.hidden = false
  }
  hideCompare () { this.compare.hidden = true }

  // ---------- Full screen, links, hash ----------
  async toggleFullscreen () {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await this.section.requestFullscreen()
    } catch { this.say('Full screen is not available here.') }
  }

  async copyLink (button) {
    const url = location.href.split('#')[0] + (location.hash || '')
    try {
      await navigator.clipboard.writeText(url)
      button.textContent = 'Link copied'
    } catch {
      button.textContent = 'Copy failed: use the address bar'
    }
    setTimeout(() => { button.textContent = 'Copy link to this view' }, 2500)
  }

  setHash (hash) {
    try { history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search) } catch {}
  }

  applyHash () {
    const hash = decodeURIComponent(location.hash.slice(1))
    if (hash.startsWith('view-')) this.flyToView(hash.slice(5))
    else if (hash.startsWith('walk-')) this.walk.enter(Math.max(0, Number(hash.slice(5)) - 1))
  }
}

// ---------- Page wiring ----------
async function boot () {
  const section = document.querySelector('[data-showcase]')
  if (!section) return
  const url = new URL(section.dataset.showcase, location.href)
  const base = url.href.replace(/[^/]*$/, '').replace(/model\/$/, '')
  const [config, stats] = await Promise.all([
    fetch(url).then(r => r.json()),
    fetch(new URL('stats.json', url)).then(r => (r.ok ? r.json() : null)).catch(() => null),
  ])
  const viewer = new Viewer(section, config, stats, base)
  const library = viewer.library = new AssetLibrary(document.querySelector('[data-asset-library]'), config, stats, base, viewer)

  fillProofStrip(config, stats)
  fillStations(config)

  const supportsWebgl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false } })()
  if (!supportsWebgl) {
    viewer.loadButton.hidden = true
    viewer.say('This browser cannot show 3D. The renders and the turntable below show the same model.')
  } else if (!lowPower && !reduceMotion) {
    // Desktop starts loading when the viewer is close to the screen; phones wait for the button.
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { io.disconnect(); viewer.load() } }, { rootMargin: '300px' })
    io.observe(section)
  }
  if (location.hash.startsWith('#asset-')) library.open(location.hash.slice(7))

  // Buttons elsewhere on the page that drive the viewer.
  document.addEventListener('click', async event => {
    const target = event.target.closest('[data-sc-view],[data-sc-fly],[data-sc-walk],[data-sc-asset]')
    if (!target) return
    event.preventDefault()
    const { scView, scFly, scWalk, scAsset } = target.dataset
    if (scAsset) return library.open(scAsset)
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    await viewer.load()
    if (!viewer.index) return
    if (scView) viewer.flyToView(scView)
    else if (scFly) {
      const spot = viewer.index.hotspots.find(h => h.id === scFly)
      if (spot) { viewer.flyToPoint(spot.position); viewer.openHotspot(spot) }
    } else if (scWalk != null) viewer.walk.enter(Math.max(0, Number(scWalk || 1) - 1))
  })
}

function fillProofStrip (config, stats) {
  const strip = document.querySelector('[data-proof]')
  if (!strip || !stats?.building) return
  const zoneTris = Object.values(stats.zones ?? {}).reduce((n, z) => n + (z.full?.triangles ?? 0), 0)
  const figures = [
    [(stats.building.full.triangles + zoneTris).toLocaleString('en-IN'), 'triangles in the web model'],
    [String(stats.building.parts), 'parts you can take apart'],
    [String((config.assets ?? []).length), 'assets you can inspect alone'],
    [mb(stats.building.full.bytes), 'desktop download'],
  ]
  strip.replaceChildren(...figures.map(([n, l]) => el('div', {}, el('strong', {}, n), el('span', {}, l))))
}

function fillStations (config) {
  const list = document.querySelector('[data-stations]')
  if (!list) return
  const keys = Object.keys(config.stations ?? {})
  list.replaceChildren(...keys.map((key, i) => {
    const b = el('button', { type: 'button' }, `${i + 1}. ${config.stations[key].label}`)
    b.dataset.scWalk = String(i + 1)
    return el('li', {}, b)
  }))
}

boot().catch(error => console.error(error))

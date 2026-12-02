// Walk mode: eye-height movement around and through the building.
// Desktop: drag (or click to capture the pointer) to look, W A S D or arrows to move, Shift to go faster.
// Touch: drag to look, the joystick to move, or tap the floor to walk there.
// Guided path: walks the walk_NN stations in order and stops at each with its caption.

import * as THREE from 'three'

const EYE = 1.65
const RADIUS = 0.35
const SPEED = 1.6
const RUN = 4.2
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const coarse = matchMedia('(pointer: coarse)').matches
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  for (const child of children) if (child != null) node.append(child)
  return node
}

export class WalkMode {
  constructor (viewer) {
    this.viewer = viewer
    this.active = false
    this.yaw = 0
    this.pitch = 0
    this.keys = new Set()
    this.stick = new THREE.Vector2()
    this.goal = null
    this.path = null
    this.down = new THREE.Raycaster()
    this.ahead = new THREE.Raycaster()
    this.buildUi()
    this.bind()
  }

  get stations () { return this.viewer.index.stations }
  get colliders () { return this.viewer.index.colliders }

  buildUi () {
    const stage = this.viewer.stage
    this.bar = el('div', { className: 'sc-walkbar', hidden: true })
    this.playButton = el('button', { type: 'button', className: 'sc-primary' }, 'Play the guided walk')
    this.playButton.addEventListener('click', () => (this.path ? this.stopPath() : this.playPath()))
    this.stationSelect = el('select')
    this.stationSelect.setAttribute('aria-label', 'Jump to a place')
    this.stationSelect.addEventListener('change', () => this.jump(Number(this.stationSelect.value)))
    const leave = el('button', { type: 'button' }, 'Back to orbit')
    leave.addEventListener('click', () => this.exit())
    this.hint = el('p', { className: 'sc-walkhint' }, coarse
      ? 'Drag to look around. Use the joystick to move, or tap the floor to walk there.'
      : 'Drag to look around, or click once to capture the mouse (Esc releases it). Move with W A S D or the arrow keys; hold Shift to walk faster.')
    this.bar.append(this.playButton, this.stationSelect, leave, this.hint)
    this.joystick = el('div', { className: 'sc-joystick', hidden: true }, el('span'))
    this.joystick.setAttribute('aria-hidden', 'true')
    stage.append(this.joystick)
    this.viewer.section.querySelector('.sc-controls').prepend(this.bar)
  }

  fillStations () {
    this.stationSelect.replaceChildren(el('option', { value: '', disabled: true, selected: true }, 'Jump to a place'),
      ...this.stations.map((s, i) => el('option', { value: String(i) }, `${i + 1}. ${s.label}`)))
  }

  bind () {
    const canvas = this.viewer.canvas
    addEventListener('keydown', e => {
      if (!this.active || e.target.closest?.('input, select, textarea')) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys.add(k)
        this.goal = null
        if (this.path) this.stopPath()
        if (k.startsWith('arrow')) e.preventDefault()
      }
      if (k === 'escape' && !document.pointerLockElement) this.exit()
    })
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()))
    addEventListener('blur', () => this.keys.clear())

    let drag = null
    canvas.addEventListener('pointerdown', e => {
      if (!this.active) return
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }
      canvas.setPointerCapture?.(e.pointerId)
    })
    canvas.addEventListener('pointermove', e => {
      if (!this.active) return
      if (document.pointerLockElement === canvas) return this.look(e.movementX, e.movementY)
      if (!drag || drag.id !== e.pointerId) return
      this.look(e.clientX - drag.x, e.clientY - drag.y)
      drag.x = e.clientX; drag.y = e.clientY
    })
    canvas.addEventListener('pointerup', e => {
      if (!this.active || !drag) return
      const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy)
      const quick = performance.now() - drag.t < 300
      drag = null
      if (moved > 6 || !quick) return
      if (e.pointerType === 'mouse' && !coarse) {
        try { canvas.requestPointerLock?.()?.catch?.(() => {}) } catch {}
      } else {
        this.walkToScreenPoint(e)
      }
    })

    // Joystick: drag inside the ring; the knob's offset sets direction and speed.
    const knob = this.joystick.firstChild
    let stickId = null
    const setStick = e => {
      const r = this.joystick.getBoundingClientRect()
      const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
      const y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
      this.stick.set(x, y)
      if (this.stick.length() > 1) this.stick.normalize()
      knob.style.transform = `translate(${this.stick.x * 32}px, ${this.stick.y * 32}px)`
    }
    this.joystick.addEventListener('pointerdown', e => { stickId = e.pointerId; this.joystick.setPointerCapture(e.pointerId); this.goal = null; if (this.path) this.stopPath(); setStick(e) })
    this.joystick.addEventListener('pointermove', e => { if (e.pointerId === stickId) setStick(e) })
    const release = e => { if (e.pointerId !== stickId) return; stickId = null; this.stick.set(0, 0); knob.style.transform = '' }
    this.joystick.addEventListener('pointerup', release)
    this.joystick.addEventListener('pointercancel', release)
  }

  look (dx, dy) {
    const k = coarse ? 0.005 : 0.003
    this.yaw -= dx * k
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.2, 1.2)
    if (this.path) this.stopPath()
  }

  toggle () { this.active ? this.exit() : this.enter(0) }

  enter (index = 0) {
    const v = this.viewer
    if (!this.stations.length) { v.say('This model has no walkthrough stations yet.'); return }
    v.stopTour()
    v.closeCard()
    v.hideCompare()
    if (v.explode) { v.setExplode(0); v.explodeRange.value = 0 }
    this.saved = { position: v.camera.position.clone(), target: v.controls.target.clone() }
    this.active = true
    v.controls.enabled = false
    v.section.classList.add('sc-walking')
    v.walkButton.textContent = 'Back to orbit'
    this.fillStations()
    this.bar.hidden = false
    this.joystick.hidden = !coarse
    v.camera.near = 0.05
    v.camera.updateProjectionMatrix()
    this.jump(Math.min(index, this.stations.length - 1), true)
    if (coarse) this.playPath()
  }

  exit (restore = true) {
    if (!this.active) return
    const v = this.viewer
    this.stopPath()
    this.active = false
    this.keys.clear()
    this.goal = null
    if (document.pointerLockElement) document.exitPointerLock()
    v.controls.enabled = true
    v.section.classList.remove('sc-walking')
    v.walkButton.textContent = 'Walk inside'
    this.bar.hidden = true
    this.joystick.hidden = true
    v.showCaption('')
    const radius = v.index.bounds.getSize(new THREE.Vector3()).length() / 2
    v.camera.near = Math.max(0.05, radius / 2000)
    v.camera.updateProjectionMatrix()
    if (restore && this.saved) v.flyTo(this.saved.position, this.saved.target, 900)
    v.setHash('')
  }

  // Ground height under a point, from walk_floor. Null when there is no floor there.
  floorAt (x, y, z) {
    const floors = this.colliders.floor
    if (!floors.length) return 0
    this.down.set(new THREE.Vector3(x, y + 1.2, z), new THREE.Vector3(0, -1, 0))
    this.down.far = 40
    const hit = this.down.intersectObjects(floors, false)[0]
    return hit ? hit.point.y : null
  }

  // Moves by delta (x, z) with wall sliding. Returns the distance actually moved.
  tryMove (pos, delta) {
    const walls = this.colliders.walls
    const step = new THREE.Vector3(delta.x, 0, delta.z)
    const length = step.length()
    if (length < 1e-6) return 0
    const feet = pos.y - EYE
    for (let attempt = 0; attempt < 2 && walls.length; attempt++) {
      const dir = step.clone().normalize()
      this.ahead.set(new THREE.Vector3(pos.x, feet + 0.9, pos.z), dir)
      this.ahead.far = step.length() + RADIUS
      const hit = this.ahead.intersectObjects(walls, false)[0]
      if (!hit) break
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      normal.y = 0
      if (normal.lengthSq() < 1e-6) return 0
      normal.normalize()
      step.addScaledVector(normal, -step.dot(normal))
      if (attempt === 1) return 0
    }
    const ground = this.floorAt(pos.x + step.x, feet, pos.z + step.z)
    if (ground == null || ground - feet > 0.45) return 0
    pos.x += step.x
    pos.z += step.z
    pos.y += (ground + EYE - pos.y) * 0.35
    return step.length()
  }

  walkToScreenPoint (event) {
    const ray = this.viewer.rayFrom(event)
    const hit = ray.intersectObjects(this.colliders.floor, false)[0]
    if (!hit) return
    this.goal = hit.point.clone()
    if (this.path) this.stopPath()
  }

  applyLook () {
    this.viewer.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'))
  }

  faceTowards (point, from) {
    const d = point.clone().sub(from)
    if (d.lengthSq() > 1e-4) this.yaw = Math.atan2(-d.x, -d.z)
    this.pitch = 0
  }

  async jump (index, instant = false, keepPath = false) {
    const s = this.stations[index]
    if (!s) return
    if (!keepPath) this.stopPath()
    const cam = this.viewer.camera
    const ground = this.floorAt(s.position.x, s.position.y + 2, s.position.z) ?? s.position.y
    const position = new THREE.Vector3(s.position.x, ground + EYE, s.position.z)
    const next = this.stations[index + 1] ?? this.stations[index - 1]
    const place = () => {
      cam.position.copy(position)
      if (next) this.faceTowards(next.position.clone().setY(position.y), position)
      this.applyLook()
      this.current = index
      this.viewer.showCaption(s.caption ? `${s.label}. ${s.caption}` : s.label)
      this.viewer.setHash(`walk-${index + 1}`)
      this.viewer.updateZones(position)
    }
    if (instant || reduceMotion) { await this.fadeAround(place, instant); return }
    await this.fadeAround(place)
  }

  async fadeAround (fn, instant = false) {
    const fade = this.viewer.fade
    if (instant) { fn(); return }
    fade.classList.add('sc-on')
    await new Promise(r => setTimeout(r, 350))
    fn()
    this.viewer.needsRender = true
    await new Promise(r => setTimeout(r, 60))
    fade.classList.remove('sc-on')
  }

  playPath () {
    if (!this.stations.length) return
    const start = this.current ?? 0
    this.path = { index: start, pause: 0, token: {} }
    this.playButton.textContent = 'Pause the walk'
    if (reduceMotion) this.stepWithFades(this.path.token)
  }

  stopPath () {
    if (!this.path) return
    this.path = null
    this.playButton.textContent = 'Play the guided walk'
  }

  // With reduced motion the guided walk fades from station to station instead of moving.
  async stepWithFades (token) {
    while (this.path && this.path.token === token) {
      const next = (this.current ?? 0) + 1
      if (next >= this.stations.length) { this.stopPath(); break }
      await new Promise(r => setTimeout(r, 5000))
      if (!this.path || this.path.token !== token) break
      await this.jump(next, false, true)
    }
  }

  update (dt) {
    const v = this.viewer
    const cam = v.camera
    const pos = cam.position
    const run = this.keys.has('shift') ? RUN : SPEED
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const right = new THREE.Vector3(-forward.z, 0, forward.x)
    const move = new THREE.Vector3()
    if (this.keys.has('w') || this.keys.has('arrowup')) move.add(forward)
    if (this.keys.has('s') || this.keys.has('arrowdown')) move.sub(forward)
    if (this.keys.has('d') || this.keys.has('arrowright')) move.add(right)
    if (this.keys.has('a') || this.keys.has('arrowleft')) move.sub(right)
    if (this.stick.lengthSq() > 0.01) {
      move.addScaledVector(forward, -this.stick.y)
      move.addScaledVector(right, this.stick.x)
    }
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(run * dt * Math.max(1, this.stick.length()))
      this.tryMove(pos, move)
    } else if (this.goal) {
      const to = this.goal.clone().sub(pos).setY(0)
      const d = to.length()
      if (d < 0.4) this.goal = null
      else {
        const desired = Math.atan2(-to.x, -to.z)
        this.yaw += shortestAngle(this.yaw, desired) * Math.min(1, dt * 4)
        if (!this.tryMove(pos, to.normalize().multiplyScalar(Math.min(d, SPEED * 1.4 * dt)))) this.goal = null
      }
    } else if (this.path && !reduceMotion) {
      this.followPath(dt)
    }
    this.applyLook()
    if ((this.zoneTick = (this.zoneTick ?? 0) + dt) > 0.5) { this.zoneTick = 0; v.updateZones(pos) }
  }

  // Scripted walk between stations. It follows the route as authored, so it ignores the wall colliders.
  followPath (dt) {
    const p = this.path
    const cam = this.viewer.camera
    if (p.pause > 0) { p.pause -= dt; return }
    const next = this.stations[p.index + 1]
    if (!next) { this.stopPath(); return }
    const ground = this.floorAt(next.position.x, next.position.y + 2, next.position.z) ?? next.position.y
    const target = new THREE.Vector3(next.position.x, ground + EYE, next.position.z)
    const to = target.clone().sub(cam.position)
    const flat = to.clone().setY(0)
    const d = flat.length()
    const desired = Math.atan2(-flat.x, -flat.z)
    this.yaw += shortestAngle(this.yaw, desired) * Math.min(1, dt * 2.5)
    this.pitch += (0 - this.pitch) * Math.min(1, dt * 2)
    if (d < 0.3) {
      p.index += 1
      this.current = p.index
      p.pause = 3.5
      this.viewer.showCaption(next.caption ? `${next.label}. ${next.caption}` : next.label)
      this.viewer.setHash(`walk-${p.index + 1}`)
      return
    }
    const step = Math.min(d, 1.4 * dt)
    cam.position.addScaledVector(flat.normalize(), step)
    const here = this.floorAt(cam.position.x, cam.position.y - EYE, cam.position.z)
    if (here != null) cam.position.y += (here + EYE - cam.position.y) * 0.3
  }
}

function shortestAngle (from, to) {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

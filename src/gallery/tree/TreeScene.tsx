import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createWinterLights } from './winterLights'
import type { Memory } from './memories'

const { damp, lerp } = THREE.MathUtils
const TAU = Math.PI * 2
// Fill the front-center and lower boughs first in smaller collections.
const BRANCH_ORDER = [4, 9, 3, 0, 8, 1, 5, 10, 2, 7, 11, 6]
const CAMERA_Z = 13
const FOV = 38
const HEIGHT = CAMERA_Z * 2 * Math.tan(FOV * Math.PI / 360)
const MOBILE = '(max-width:760px), (max-height:520px), (max-width:1024px) and (pointer:coarse)'

export interface TreeControl {
  yaw: number
  tilt: number
  dragging: boolean
  nearest: string | null
  hit: (x: number, y: number) => string | null
}
interface SceneProps {
  control: TreeControl
  cards: Memory[]
  expanded: boolean
  selected: string | null
  paused?: boolean
}

// Work in canvas-relative CSS pixels. Measuring the actual toolbar and note
// bounds also accounts for display cutouts, browser bars and longer note text.
function useFrameArea(canvas: HTMLCanvasElement, mobile: boolean, reading: boolean) {
  const area = useRef({
    browse: { top: 0, bottom: 0, left: 0, right: 0 },
    read: { top: 0, bottom: 0, left: 0, right: 0 },
  })
  useLayoutEffect(() => {
    const gallery = canvas.closest('.sg-gallery-root')
    if (!mobile || !gallery) return
    const get = (selector: string) => gallery.querySelector<HTMLElement>(selector)
    const tabs = get('.sg-room-tabs'), controls = get('.ct-controls')
    const camera = get('.tree-gesture'), note = get('.ct-note')
    function measure() {
      const rect = canvas.getBoundingClientRect()
      const portrait = rect.height >= rect.width
      const top = (tabs?.getBoundingClientRect().bottom ?? rect.top) - rect.top + 9
      let bottom = reading ? 14 : rect.bottom - (controls?.getBoundingClientRect().top ?? rect.bottom) + 8
      let left = 10, right = 10
      const preview = camera?.querySelector('.tree-gesture-preview')?.getBoundingClientRect()
      if (reading && note) {
        const panel = note.getBoundingClientRect()
        if (portrait) bottom = rect.bottom - panel.top + 12
        else right = rect.right - panel.left + 14
      }
      if (preview?.height) {
        if (portrait || reading) bottom = Math.max(bottom, rect.bottom - preview.top + 6)
        else if (preview.top < rect.bottom - bottom - 6) left = preview.right - rect.left + 8
      }
      area.current[reading ? 'read' : 'browse'] = { top, bottom, left, right }
    }
    measure()
    // On rotation, iOS can report the new viewport before updating the safe
    // area. A position-only change to the toolbar won't notify ResizeObserver.
    let followup: number | undefined
    function afterRotation() {
      window.clearTimeout(followup)
      followup = window.setTimeout(measure, 320)
    }
    window.addEventListener('resize', afterRotation)
    window.visualViewport?.addEventListener('resize', afterRotation)
    const observer = new ResizeObserver(measure)
    for (const el of [canvas, tabs, controls, camera, note]) if (el) observer.observe(el)
    // A floating preview can appear without resizing its toggle button.
    const observerHUD = new MutationObserver(measure)
    if (camera) observerHUD.observe(camera, { childList: true, attributes: true, attributeFilter: ['data-enabled'] })
    return () => {
      observer.disconnect()
      observerHUD.disconnect()
      window.clearTimeout(followup)
      window.removeEventListener('resize', afterRotation)
      window.visualViewport?.removeEventListener('resize', afterRotation)
    }
  }, [canvas, mobile, reading])
  return area
}

// The frame, inner gold fillet and the photograph share one quad. Padding is
// measured relative to the long edge so portrait and landscape prints match.
function makePrint(item: Memory, mobile: boolean) {
  const group = new THREE.Group()
  const geometry = new THREE.PlaneGeometry()
  const paper = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color: 0xffe1aa}))
  const bevel = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color: 0xb88040}))
  const photo = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
  group.add(paper, bevel, photo)
  photo.position.z = .009
  bevel.position.z = .005
  paper.userData.id = item.id
  let alive = true
  function resize(ratio: number) {
    const w = Math.min(1, ratio), h = Math.min(1, 1 / ratio)
    photo.scale.set(w, h, 1)
    bevel.scale.set(w + .022, h + .022, 1)
    paper.scale.set(w + .105, h + .166, 1)
    paper.position.y = -.031
  }
  resize(1.45)
  const texture = new THREE.TextureLoader().load(item.imageUrl, map => {
    if (!alive) { map.dispose(); return }
    const { width, height } = map.image
    resize(width / height)
    // The bundled postcards include 2K+ originals. Keep only a screen-sized
    // texture on small GPUs, without altering the photo stored in IndexedDB.
    const limit = Math.min(1024, Math.max(640, Math.min(innerWidth, innerHeight) * 1.6))
    if (mobile && Math.max(width, height) > limit) {
      const scale = limit / Math.max(width, height)
      const thumb = document.createElement('canvas')
      thumb.width = Math.max(1, Math.round(width * scale))
      thumb.height = Math.max(1, Math.round(height * scale))
      const ctx = thumb.getContext('2d')
      if (ctx) {
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(map.image, 0, 0, thumb.width, thumb.height)
        map.image = thumb
      }
    }
    photo.material.map = map
    photo.material.needsUpdate = true
  })
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return {
    group, photo, paper, bevel, url: item.imageUrl, focus: 0,
    dispose() {
      alive = false
      group.removeFromParent()
      texture.dispose()
      if (texture.image instanceof HTMLCanvasElement) texture.image.width = texture.image.height = 0
      geometry.dispose()
      for (const mesh of [paper, bevel, photo]) mesh.material.dispose()
    },
  }
}

function Stage({ control, cards, expanded, selected, mobile }: SceneProps & { mobile: boolean }) {
  const { gl, camera, scene, size, viewport } = useThree()
  const world = useRef<ReturnType<typeof createWinterLights> | null>(null)
  const composer = useRef<EffectComposer | null>(null)
  const glow = useRef<UnrealBloomPass | null>(null)
  const frame = useFrameArea(gl.domElement, mobile, !!selected)
  const prints = useRef(new Map<string, ReturnType<typeof makePrint>>())
  const spin = useRef({ yaw: 0, tilt: 0, speed: 0, time: 0 })
  const scratch = useRef(new THREE.Vector3())

  useLayoutEffect(() => {
    const lights = createWinterLights()
    world.current = lights
    const objects = [lights.sky, lights.frost, lights.tree, lights.star]
    scene.add(...objects)
    // Some mobile WebGL2 contexts can sample HDR textures but cannot render to them.
    const hdr = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')
    const fx = new EffectComposer(gl, hdr ? undefined : new THREE.WebGLRenderTarget(1, 1))
    const bloom = hdr ? new UnrealBloomPass(new THREE.Vector2(256, 256), .31, .55, 1.08) : null
    glow.current = bloom
    const output = new OutputPass()
    fx.addPass(new RenderPass(scene, camera))
    if (bloom) fx.addPass(bloom)
    fx.addPass(output)
    composer.current = fx
    const ray = new THREE.Raycaster()
    const registry = prints.current
    control.hit = (x, y) => {
      const rect = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(
        2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height,
      ), camera)
      const hits = ray.intersectObjects(Array.from(registry.values(), p => p.paper), false)
      if (hits.length) return hits[0].object.userData.id
      if (!window.matchMedia('(pointer:coarse)').matches) return null
      // Keep precise ray hits first, then allow a 44px touch target for small prints.
      let nearest: string | null = null, best = 22
      const point = new THREE.Vector3()
      for (const [id, print] of registry) {
        print.paper.getWorldPosition(point).project(camera)
        const gap = Math.hypot((point.x + 1) * rect.width / 2 - x + rect.left,
                               (1 - point.y) * rect.height / 2 - y + rect.top)
        if (gap < best) { best = gap; nearest = id }
      }
      return nearest
    }
    return () => {
      control.hit = () => null
      control.nearest = null
      for (const print of registry.values()) print.dispose()
      registry.clear()
      for (const root of objects) {
        root.removeFromParent()
        root.traverse(node => {
          if (node instanceof THREE.Mesh || node instanceof THREE.Points) {
            node.geometry.dispose()
            node.material.dispose()
          }
        })
      }
      bloom?.materialHighPassFilter.dispose()
      bloom?.dispose()
      glow.current = null
      output.dispose()
      fx.dispose()
      composer.current = null
      world.current = null
    }
  }, [gl, scene, camera, control])

  useLayoutEffect(() => {
    composer.current?.setPixelRatio(viewport.dpr)
    composer.current?.setSize(size.width, size.height)
    // Only reduce bloom's blur pyramid. Prints stay at the canvas resolution.
    if (mobile) glow.current?.setSize(size.width * viewport.dpr * .67, size.height * viewport.dpr * .67)
    world.current?.frost.geometry.setDrawRange(0, mobile ? 790 : Infinity)
  }, [size.width, size.height, viewport.dpr, mobile])

  useLayoutEffect(() => {
    const registry = prints.current
    for (const [id, print] of registry) {
      if (!cards.some(item => item.id === id && print.url === item.imageUrl)) {
        print.dispose()
        registry.delete(id)
      }
    }
    for (const item of cards) {
      if (registry.has(item.id)) continue
      const print = makePrint(item, mobile)
      registry.set(item.id, print)
      scene.add(print.group)
    }
  }, [cards, scene, mobile])

  useFrame((_, elapsed) => {
    if (!world.current || !composer.current) return
    const dt = Math.min(.08, elapsed)
    const { tree, star, uniforms: u } = world.current
    const s = spin.current
    const aspect = size.width / size.height
    const { browse, read } = frame.current
    const units = HEIGHT / size.height
    const width = Math.max(1, size.width - browse.left - browse.right) * units
    const height = Math.max(1, size.height - browse.top - browse.bottom) * units
    // Allow room for the star, the outermost tilted frame and perspective.
    const fit = mobile ? Math.max(.30, Math.min(1, width / 6.52, height / 7.44))
      : Math.min(1, aspect * 1.53, Math.max(.65, 1.25 - 177 / size.height))
    const fitY = mobile ? Math.max(fit, Math.min(height / 7.44, fit * 1.27)) : fit
    const sphere = mobile ? Math.max(.30, Math.min(1, height / 7.72)) : .97
    const stretch = mobile ? Math.min(1.68, width / (7.9 * sphere)) : Math.min(1.68, 1.08 * aspect)
    const t = s.time += dt
    s.speed = damp(s.speed, control.dragging || selected ? 0 : .087, 3, dt)
    control.yaw += dt * s.speed
    s.yaw = damp(s.yaw, control.yaw, 7.2, dt)
    s.tilt = damp(s.tilt, control.tilt, 6, dt)
    u.spread.value = damp(u.spread.value, expanded ? 1 : 0, 3.3, dt)
    u.dim.value = damp(u.dim.value, selected ? .14 : 1, 5, dt)
    u.time.value = t
    u.aspect.value = aspect
    u.fit.value = fit
    u.pixels.value = gl.domElement.height
    const spread = THREE.MathUtils.smoothstep(u.spread.value, 0, 1)
    tree.rotation.set(s.tilt, s.yaw, 0, 'XYZ')
    const cloud = Math.min(1, aspect * 1.12)
    const horizontal = lerp(fit, cloud, spread)
    tree.scale.set(horizontal, lerp(fitY, Math.max(cloud, sphere), spread), horizontal)
    tree.position.x = mobile ? (browse.left - browse.right) * units / 2 : 0
    tree.position.y = mobile ? (browse.bottom - browse.top) * units / 2 : 0
    u.origin.value.set(tree.position.x, tree.position.y).multiplyScalar(2 / HEIGHT)
    u.heightFit.value = fitY
    star.position.set(0, fitY * (3.015 + .024 * Math.sin(t * 1.8)), 0)
      .applyQuaternion(tree.quaternion).add(tree.position)
    star.rotation.y = .34 * Math.sin(t * .93)
    star.rotation.z = .08 * Math.sin(t * .58)
    star.scale.setScalar(fit * (1 - spread) * (.98 + .045 * Math.cos(t * 2.1)))
    star.material.color.setScalar(u.dim.value)
    const point = scratch.current
    let nearest = null
    let minDistance = Infinity
    const count = cards.length
    const targetZ = 8
    const visibleH = HEIGHT * (CAMERA_Z - targetZ) / CAMERA_Z
    const visibleW = visibleH * aspect
    const side = Math.min(360, size.width * .36) / size.width
    const pixel = visibleH / size.height
    const maxW = mobile ? Math.max(1, size.width - read.left - read.right) * pixel * .96 : visibleW * (.9 - side)
    const maxH = mobile ? Math.max(1, size.height - read.top - read.bottom) * pixel * .95 : visibleH * .66
    const sideOffset = mobile ? (read.left - read.right) * pixel / 2 : -visibleW * side * .48
    const topOffset = mobile ? (read.bottom - read.top) * pixel / 2 : 0
    const base = (.69 - .01 * (count - 12)) * Math.pow(fit, .56)
    for (let i = 0; i < count; i++) {
      const print = prints.current.get(cards[i].id)
      if (!print) continue
      const { group, photo, paper, bevel } = print
      const focused = selected === cards[i].id
      print.focus = damp(print.focus, focused ? 1 : 0, 6.6, dt)
      const f = print.focus
      // Follow a widening helix with fewer frames at the narrow top.
      const sparse = count < BRANCH_ORDER.length
      const n = Math.max(count, BRANCH_ORDER.length)
      const branch = sparse ? BRANCH_ORDER[i] : i
      const v = Math.pow((branch + .38) / n, .78)
      const angle = (v - Math.pow(.38 / n, .78)) * TAU * (2.76 + .05 * (n - 12)) + (sparse ? -.65 : .3)
      const radius = .54 + v * 1.96
      const az = i * 2.39996
      const h = 1 - 2 * (i + .5) / count
      const orbit = Math.sqrt(1 - h * h) * 3.05
      point.set(
        lerp(Math.sin(angle) * radius * fit, Math.sin(az) * orbit * sphere, spread),
        lerp((2.19 - v * 4.46) * fitY, h * 3.05 * sphere, spread) + .038 * Math.sin(1.26 * t + i),
        lerp(Math.cos(angle) * radius * fit, Math.cos(az) * orbit * sphere, spread),
      ).applyQuaternion(tree.quaternion)
      // Stretch only after rotating the sphere, keeping all azimuths inside portrait viewports.
      point.x *= lerp(1, stretch, spread)
      point.add(tree.position)
      const zScale = CAMERA_Z / (CAMERA_Z - point.z)
      const depth = THREE.MathUtils.smoothstep(point.z, -1.35, .64)
      const restingSize = base * (.84 + .16 * depth + spread * .42)
      if (mobile) {
        // Near-side prints grow in perspective as the globe turns. Constrain
        // their outer edges, including the frame's slight roll, to the safe area.
        const marginX = restingSize * (.5 * paper.scale.x + .09 * paper.scale.y + .006)
        const marginY = restingSize * (.5 * paper.scale.y + .09 * paper.scale.x + .031)
        const x = tree.position.x / zScale, y = tree.position.y / zScale
        const sx = Math.max(0, width / (2 * zScale) - marginX)
        const sy = Math.max(0, height / (2 * zScale) - marginY)
        point.x = THREE.MathUtils.clamp(point.x, x - sx, x + sx)
        point.y = THREE.MathUtils.clamp(point.y, y - sy, y + sy)
      }
      // Measure in projected pixels even when a card is held at a safe edge.
      const dist = (point.x ** 2 + point.y ** 2) * zScale ** 2
      if (dist < minDistance) { minDistance = dist; nearest = cards[i].id }
      const ratio = paper.scale.x / paper.scale.y
      const readScale = Math.min(maxW / ratio, maxH) / paper.scale.y
      group.position.set(lerp(point.x, sideOffset, f), lerp(point.y, topOffset + readScale * .031, f), lerp(point.z, targetZ, f))
      group.scale.setScalar(lerp(restingSize, readScale, f))
      group.rotation.z = (.135 * Math.sin(i * 43.6 + 2) + .028 * Math.sin(.73 * t + i)) * (1 - f)
      const light = lerp((.31 + .69 * depth) * u.dim.value, 1, f)
      photo.material.color.setScalar(light)
      // Keep the paper below the bloom cutoff as it approaches the lens.
      paper.material.color.setRGB(1.44, 1.14, .77).multiplyScalar(light * (1 - f * .21))
      bevel.material.color.setRGB(.63, .31, .09).multiplyScalar(light)
    }
    control.nearest = nearest
    composer.current.render(dt)
  }, 1)
  return null
}

export function TreeScene(props: SceneProps) {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE).matches)
  const [hidden, setHidden] = useState(() => document.hidden)
  useEffect(() => {
    const screen = window.matchMedia(MOBILE)
    const updateSize = () => setMobile(screen.matches)
    const updateVisibility = () => setHidden(document.hidden)
    screen.addEventListener('change', updateSize)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      screen.removeEventListener('change', updateSize)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [])
  return (
    <Canvas
      camera={{ position: [0, 0, CAMERA_Z], fov: FOV, near: .1, far: 55 }}
      frameloop={hidden || props.paused ? 'never' : 'always'}
      dpr={[1, mobile ? 1.35 : 1.6]} gl={{ toneMapping: THREE.ACESFilmicToneMapping, antialias: false, alpha: false }}
    >
      <Stage {...props} mobile={mobile} />
    </Canvas>
  )
}

import { useEffect, useRef } from 'react'
import * as THREE from 'three'

interface HeroWindow3DProps {
  /** 来自声途当前北京时间时段，微调光色氛围（默认保持治愈午后暖阳基调） */
  periodId?: string
  /** 离开启动页时暂停循环 */
  paused?: boolean
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const SKY_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uWarmShift;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    vec3 s = normalize(uSunDir);
    float h = clamp(d.y, -0.2, 1.0);

    // 温暖治愈午后天空（线性空间，高分屏下清透细腻、绝不过曝）
    vec3 horCream = mix(vec3(1.05, 0.84, 0.60), vec3(1.12, 0.72, 0.44), uWarmShift);
    vec3 midSky   = mix(vec3(0.62, 0.76, 0.90), vec3(0.56, 0.62, 0.80), uWarmShift);
    vec3 zenith   = mix(vec3(0.32, 0.52, 0.78), vec3(0.24, 0.34, 0.62), uWarmShift);
    vec3 lower    = vec3(0.86, 0.76, 0.62);

    vec3 col = mix(horCream, midSky, smoothstep(0.0, 0.38, max(h, 0.0)));
    col = mix(col, zenith, smoothstep(0.30, 0.90, max(h, 0.0)));
    col = mix(lower, col, smoothstep(-0.14, 0.04, h));

    float sunCos = max(dot(d, s), 0.0);
    float glow = pow(max(sunCos, 0.0001), 4.5) * 0.48;
    float halo = pow(max(sunCos, 0.0001), 32.0) * 0.82;
    float disc = smoothstep(0.996, 0.9992, sunCos) * 1.05;

    col += vec3(1.0, 0.86, 0.62) * (glow + halo) + vec3(1.0, 0.96, 0.88) * disc;
    col = clamp(col, vec3(0.0), vec3(2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`

const CURTAIN_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uSide; // +1 左侧帘，-1 右侧帘

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPleat;

  float disp(vec2 uv, float t, float ph, float side) {
    float drop = clamp(1.0 - uv.y, 0.0, 1.0);
    float loose = pow(max(drop, 0.0001), 1.35);
    float freeEdge = side > 0.0 ? uv.x : (1.0 - uv.x);
    float edgeMask = mix(0.55, 1.25, smoothstep(0.0, 1.0, freeEdge));

    // 细腻建筑蛇形褶皱 + 缓慢微风向室内轻拂
    float pleat = (0.5 + 0.5 * sin(uv.x * 20.0 + ph)) * mix(0.048, 0.022, drop);
    float gust1 = sin(t * 0.68 + ph + drop * 2.3 + uv.x * 2.1) * 0.088;
    float gust2 = sin(t * 1.24 + ph * 1.7 - drop * 3.6 + uv.x * 4.2) * 0.028;
    float flutter = sin(t * 2.15 + drop * 6.0 + uv.x * 7.5 + ph) * 0.008;
    float billow = (0.062 + 0.026 * sin(t * 0.4 + ph)) * loose;

    return max(0.0, pleat + (billow + (gust1 + gust2 + flutter) * loose) * edgeMask);
  }

  void main() {
    vUv = uv;
    vec3 p = position;

    float d0 = disp(uv, uTime, uPhase, uSide);
    float eps = 0.016;
    float dx = disp(uv + vec2(eps, 0.0), uTime, uPhase, uSide) - d0;
    float dy = disp(uv + vec2(0.0, eps), uTime, uPhase, uSide) - d0;

    p.z += d0;
    float drop = clamp(1.0 - uv.y, 0.0, 1.0);
    p.x += sin(uTime * 0.62 + uPhase + drop * 2.0) * 0.024 * pow(max(drop, 0.0001), 1.5);

    vec3 tx = normalize(vec3(eps * 0.9, 0.0, dx));
    vec3 ty = normalize(vec3(0.0, eps * 3.4, dy));
    vec3 nLocal = normalize(cross(tx, ty));

    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * nLocal);
    vPleat = 0.5 + 0.5 * sin(uv.x * 20.0 + uPhase);

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const CURTAIN_FRAG = /* glsl */ `
  uniform sampler2D uFabricMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPleat;

  void main() {
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    vec3 weave = texture2D(uFabricMap, vUv * vec2(3.5, 13.0)).rgb;
    float luma = dot(weave, vec3(0.299, 0.587, 0.114));
    float thread = mix(0.92, 1.06, luma);

    float ndotl = abs(dot(N, L));
    float wrapDiff = smoothstep(-0.2, 1.0, dot(N, L) * 0.5 + 0.5);
    float pleatAO = mix(0.84, 1.04, vPleat);

    float backlit = pow(max(dot(-V, L), 0.0001), 2.3);
    float rim = pow(max(1.0 - abs(dot(N, V)), 0.0001), 2.0);
    float heightLight = smoothstep(0.0, 0.85, vUv.y);

    vec3 baseCol = vec3(0.95, 0.90, 0.82) * (0.64 + 0.24 * wrapDiff) * pleatAO * thread;
    vec3 sunGlow = vec3(1.0, 0.84, 0.58) * (0.42 + 0.62 * backlit + 0.26 * ndotl) * mix(0.78, 1.12, heightLight);
    vec3 color = clamp(baseCol + sunGlow * 0.58 + vec3(1.0, 0.88, 0.66) * rim * 0.22, vec3(0.0), vec3(1.65));

    float fresnel = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0001), 1.65);
    float alpha = clamp(mix(0.42, 0.78, fresnel) * mix(0.92, 1.04, luma), 0.32, 0.84);

    gl_FragColor = vec4(color, alpha);
  }
`

const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const BEAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeFade = pow(max(abs(dot(N, V)), 0.0001), 1.75);
    float axial = smoothstep(0.0, 0.68, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
    axial = pow(max(axial, 0.0001), 1.3);

    // 柔和模拟木格栅切分出的细腻丁达尔光丝
    float shafts = 0.72 + 0.28 * sin(vUv.x * 18.8495 + 0.8) * sin(vUv.x * 6.2831 - uTime * 0.14);
    float shimmer = 0.91 + 0.09 * sin(vUv.y * 6.5 - uTime * 0.32);

    float alpha = edgeFade * axial * shafts * shimmer * uIntensity;
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`

const DUST_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uDpr;
  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float t = uTime * aSpeed + aPhase;
    p.x += sin(t * 0.62 + aPhase) * 0.13;
    p.y += sin(t * 0.45 + aPhase * 1.4) * 0.10 + cos(t * 0.24) * 0.04;
    p.z += cos(t * 0.55 + aPhase * 0.8) * 0.12;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.48 + 0.52 * sin(uTime * 1.2 + aPhase * 3.1);
    float distFade = smoothstep(9.5, 1.8, -mv.z);
    vAlpha = 0.78 * twinkle * distFade;
    gl_PointSize = clamp((aScale * uDpr * 250.0) / max(-mv.z, 0.6), 1.8, 14.0);
  }
`

const DUST_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;
    float bokeh = pow(max(1.0 - r * 2.0, 0.0001), 2.1);
    gl_FragColor = vec4(1.0, 0.89, 0.66, bokeh * vAlpha);
  }
`

function applyWorldUVs(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  if (!pos || !norm) return geo
  const uvs = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const nz = Math.abs(norm.getZ(i))
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x
      uvs[i * 2 + 1] = z
    } else if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z
      uvs[i * 2 + 1] = y
    } else {
      uvs[i * 2] = x
      uvs[i * 2 + 1] = y
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  return geo
}

/**
 * 首页轻量化高清 3D 午后暖阳窗景背景（直连 Three.js，DPR=2 极致锐利流畅）
 * - 木格栅拱形落地窗 + 38cm 真内凹窗台 + 2K 奶油微水泥墙与人字橡木地板
 * - 微风轻拂的半透明亚麻纱帘（GLSL 实时风场 + 逆光暖透射）
 * - 斜射丁达尔暖光束（God Rays）与漂浮金色微尘
 * - 丝滑鼠标 3D 视差（与 3D 回忆展厅视觉风格一脉相承，极低 GPU 占用）
 */
export default function HeroWindow3D({ periodId = 'afternoon', paused = false }: HeroWindow3DProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  useEffect(() => {
    const container = hostRef.current
    if (!container) return undefined

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const dpr = Math.min(window.devicePixelRatio || 1, window.matchMedia('(pointer: coarse)').matches ? 1.3 : 2)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
    } catch {
      // Keep mobile navigation and the gallery shortcut usable without WebGL.
      return
    }
    renderer.setPixelRatio(dpr)
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#2a2118')

    // 构图：镜头轻微偏左斜望中央偏右的落地拱形木格栅窗，
    // 左侧大面积受柔光的奶油微水泥墙为白色大标题留出干净通透的衬底，中右侧呈现窗景与光束主体
    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / Math.max(container.clientHeight || window.innerHeight, 1),
      0.1,
      90
    )
    const baseCamPos = new THREE.Vector3(-0.68, 1.84, 4.72)
    const baseLookAt = new THREE.Vector3(0.46, 1.90, -0.3)
    camera.position.copy(baseCamPos)
    camera.lookAt(baseLookAt)

    const disposables: Array<{ dispose: () => void }> = []
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res)
      return res
    }

    // 复用已打包在 public/gallery-assets/ 的 2K PBR 贴图（零额外资源体积）
    const texLoader = new THREE.TextureLoader()
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 16)
    const loadTex = (url: string, isColor: boolean, repeatX: number, repeatY: number) => {
      const t = track(texLoader.load(url))
      t.wrapS = THREE.RepeatWrapping
      t.wrapT = THREE.RepeatWrapping
      t.repeat.set(repeatX, repeatY)
      t.anisotropy = maxAniso
      t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
      return t
    }

    const plasterMap = loadTex('/gallery-assets/textures/plaster/albedo.jpg', true, 0.42, 0.42)
    const plasterNor = loadTex('/gallery-assets/textures/plaster/normal.jpg', false, 0.42, 0.42)
    const plasterRough = loadTex('/gallery-assets/textures/plaster/roughness.jpg', false, 0.42, 0.42)

    const woodMap = loadTex('/gallery-assets/textures/wood/albedo.jpg', true, 0.85, 0.85)
    const woodNor = loadTex('/gallery-assets/textures/wood/normal.jpg', false, 0.85, 0.85)
    const woodRough = loadTex('/gallery-assets/textures/wood/roughness.jpg', false, 0.85, 0.85)

    const floorMap = loadTex('/gallery-assets/textures/floor/albedo.jpg', true, 0.55, 0.55)
    const floorNor = loadTex('/gallery-assets/textures/floor/normal.jpg', false, 0.55, 0.55)
    const floorRough = loadTex('/gallery-assets/textures/floor/roughness.jpg', false, 0.55, 0.55)

    const fabricMap = loadTex('/gallery-assets/textures/fabric/albedo.jpg', true, 1, 1)

    // 午后金色太阳方向（从窗外右上方斜射向左下方，将木格栅光影斜投在微水泥墙与橡木地板上）
    const sunDir = new THREE.Vector3(0.46, 0.42, -0.78).normalize()
    const warmShift = periodId === 'sunset' || periodId === 'dusk' ? 0.65 : 0.15

    // 1. 窗外温暖午后天空穹顶
    const skyMat = track(
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: {
          uSunDir: { value: sunDir.clone() },
          uWarmShift: { value: warmShift },
        },
        side: THREE.BackSide,
        depthWrite: false,
      })
    )
    const skyGeo = track(new THREE.SphereGeometry(42, 36, 24))
    scene.add(new THREE.Mesh(skyGeo, skyMat))

    // 2. 建筑墙体（含真实半圆拱形通高窗洞，中心置于 x = +0.58，与左右 UI 黄金契合）
    const winX = 0.58
    const winW = 2.48
    const halfWin = winW / 2
    const sillY = 0.34
    const springY = 2.66
    const archR = halfWin
    const wallDepth = 0.4

    const wallShape = new THREE.Shape()
    wallShape.moveTo(-6.5, 0)
    wallShape.lineTo(6.5, 0)
    wallShape.lineTo(6.5, 4.8)
    wallShape.lineTo(-6.5, 4.8)
    wallShape.closePath()

    const archHole = new THREE.Path()
    archHole.moveTo(winX - halfWin, sillY)
    archHole.lineTo(winX + halfWin, sillY)
    archHole.lineTo(winX + halfWin, springY)
    archHole.absarc(winX, springY, archR, 0, Math.PI, false)
    archHole.lineTo(winX - halfWin, sillY)
    archHole.closePath()
    wallShape.holes.push(archHole)

    const wallGeo = track(
      applyWorldUVs(
        new THREE.ExtrudeGeometry(wallShape, {
          depth: wallDepth,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 2,
          curveSegments: 40,
        })
      )
    )
    wallGeo.translate(0, 0, -wallDepth)

    const plasterMat = track(
      new THREE.MeshStandardMaterial({
        map: plasterMap,
        normalMap: plasterNor,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: plasterRough,
        roughness: 0.92,
        color: '#f5ece0',
      })
    )
    const mainWall = new THREE.Mesh(wallGeo, plasterMat)
    mainWall.castShadow = true
    mainWall.receiveShadow = true
    scene.add(mainWall)

    // 左侧回归侧墙（接住斜射穿窗而来的清晰拱形木格栅光影，让左侧文字背后的墙面充满诗意光斑！）
    const leftSideWallGeo = track(applyWorldUVs(new THREE.BoxGeometry(0.3, 4.8, 8.5)))
    const leftSideWall = new THREE.Mesh(leftSideWallGeo, plasterMat)
    leftSideWall.position.set(-2.95, 2.4, 3.8)
    leftSideWall.receiveShadow = true
    scene.add(leftSideWall)

    // 人字拼暖橡木地板 + 12cm 木质踢脚线
    const floorGeo = track(applyWorldUVs(new THREE.BoxGeometry(13, 0.16, 10)))
    const floorMat = track(
      new THREE.MeshPhysicalMaterial({
        map: floorMap,
        normalMap: floorNor,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: floorRough,
        roughness: 0.72,
        color: '#f2e2cb',
        clearcoat: 0.2,
        clearcoatRoughness: 0.32,
      })
    )
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.position.set(0, -0.08, 3.6)
    floor.receiveShadow = true
    scene.add(floor)

    // 3. 暖橡木材质：38cm 深内凹窗台 + 拱形木格栅窗框 + 12cm 踢脚线
    const woodMat = track(
      new THREE.MeshStandardMaterial({
        map: woodMap,
        normalMap: woodNor,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: woodRough,
        roughness: 0.56,
        color: '#d4b287',
      })
    )

    // 踢脚线
    const skirtBackGeo = track(applyWorldUVs(new THREE.BoxGeometry(12.5, 0.12, 0.022)))
    const skirtBack = new THREE.Mesh(skirtBackGeo, woodMat)
    skirtBack.position.set(0, 0.06, 0.011)
    skirtBack.receiveShadow = true
    scene.add(skirtBack)

    const skirtLeftGeo = track(applyWorldUVs(new THREE.BoxGeometry(0.022, 0.12, 8.5)))
    const skirtLeft = new THREE.Mesh(skirtLeftGeo, woodMat)
    skirtLeft.position.set(-2.79, 0.06, 3.8)
    skirtLeft.receiveShadow = true
    scene.add(skirtLeft)

    // 深内凹暖橡木窗台板
    const sillGeo = track(applyWorldUVs(new THREE.BoxGeometry(winW + 0.08, 0.055, wallDepth + 0.06)))
    const sillMesh = new THREE.Mesh(sillGeo, woodMat)
    sillMesh.position.set(winX, sillY - 0.015, -wallDepth / 2 + 0.025)
    sillMesh.castShadow = true
    sillMesh.receiveShadow = true
    scene.add(sillMesh)

    // 拱形木格栅窗框组（置于墙体内凹 z = -0.24 处）
    const windowGroup = new THREE.Group()
    windowGroup.position.set(winX, 0, -0.24)
    scene.add(windowGroup)

    const addBar = (w: number, h: number, d: number, x: number, y: number, rz = 0) => {
      const g = track(applyWorldUVs(new THREE.BoxGeometry(w, h, d)))
      const m = new THREE.Mesh(g, woodMat)
      m.position.set(x, y, 0)
      m.rotation.z = rz
      m.castShadow = true
      m.receiveShadow = true
      windowGroup.add(m)
    }

    const rectH = springY - sillY
    // 外框左右竖梃、底框与起拱线主横梁
    addBar(0.062, rectH, 0.072, -halfWin + 0.03, sillY + rectH / 2)
    addBar(0.062, rectH, 0.072, halfWin - 0.03, sillY + rectH / 2)
    addBar(winW - 0.02, 0.055, 0.072, 0, sillY + 0.04)
    addBar(winW - 0.02, 0.058, 0.072, 0, springY)

    // 内部 2 根竖向细木梃 + 2 根横向细木梃
    addBar(0.038, rectH - 0.04, 0.048, -winW / 6, sillY + rectH / 2)
    addBar(0.038, rectH - 0.04, 0.048, winW / 6, sillY + rectH / 2)
    addBar(winW - 0.08, 0.035, 0.046, 0, sillY + 0.78)
    addBar(winW - 0.08, 0.035, 0.046, 0, sillY + 1.56)

    // 拱顶外弧形木框
    const archOuterShape = new THREE.Shape()
    archOuterShape.absarc(0, 0, archR + 0.014, 0, Math.PI, false)
    archOuterShape.lineTo(-(archR - 0.058), 0)
    archOuterShape.absarc(0, 0, archR - 0.058, Math.PI, 0, true)
    archOuterShape.closePath()
    const archOuterGeo = track(
      applyWorldUVs(
        new THREE.ExtrudeGeometry(archOuterShape, { depth: 0.072, bevelEnabled: false, curveSegments: 36 })
      )
    )
    archOuterGeo.translate(0, 0, -0.036)
    const archOuterMesh = new THREE.Mesh(archOuterGeo, woodMat)
    archOuterMesh.position.set(0, springY, 0)
    archOuterMesh.castShadow = true
    windowGroup.add(archOuterMesh)

    // 拱顶内半圆木环 + 3 根精准放射状木格栅辐条
    const innerR = archR * 0.46
    const innerRingShape = new THREE.Shape()
    innerRingShape.absarc(0, 0, innerR, 0, Math.PI, false)
    innerRingShape.lineTo(-(innerR - 0.032), 0)
    innerRingShape.absarc(0, 0, innerR - 0.032, Math.PI, 0, true)
    innerRingShape.closePath()
    const innerRingGeo = track(
      applyWorldUVs(
        new THREE.ExtrudeGeometry(innerRingShape, { depth: 0.048, bevelEnabled: false, curveSegments: 28 })
      )
    )
    innerRingGeo.translate(0, 0, -0.024)
    const innerRingMesh = new THREE.Mesh(innerRingGeo, woodMat)
    innerRingMesh.position.set(0, springY, 0)
    innerRingMesh.castShadow = true
    windowGroup.add(innerRingMesh)

    const spokeLen = archR - innerR + 0.02
    const midR = innerR + (archR - innerR) / 2
    for (const ang of [Math.PI * 0.22, Math.PI * 0.5, Math.PI * 0.78]) {
      addBar(0.034, spokeLen, 0.044, Math.cos(ang) * midR, springY + Math.sin(ang) * midR, ang - Math.PI / 2)
    }

    // 4. 微风轻拂的半透明亚麻纱帘（左右双幅优雅垂挂，内侧自由飘动）
    const railMat = track(new THREE.MeshStandardMaterial({ color: '#382f27', metalness: 0.7, roughness: 0.38 }))
    const railGeo = track(new THREE.BoxGeometry(winW + 1.1, 0.026, 0.028))
    const railMesh = new THREE.Mesh(railGeo, railMat)
    railMesh.position.set(winX, 4.06, 0.14)
    scene.add(railMesh)

    const curtainGeo = track(new THREE.PlaneGeometry(0.96, 3.92, 34, 52))
    const curtainMats: THREE.ShaderMaterial[] = []
    ;[
      { x: winX - 0.94, phase: 0.4, side: 1.0 },
      { x: winX + 0.94, phase: 1.9, side: -1.0 },
    ].forEach((c) => {
      const mat = track(
        new THREE.ShaderMaterial({
          vertexShader: CURTAIN_VERT,
          fragmentShader: CURTAIN_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uPhase: { value: c.phase },
            uSide: { value: c.side },
            uFabricMap: { value: fabricMap },
            uSunDir: { value: sunDir.clone() },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      )
      curtainMats.push(mat)
      const mesh = new THREE.Mesh(curtainGeo, mat)
      mesh.position.set(c.x, 4.02 - 3.92 / 2, 0.15)
      mesh.renderOrder = 3
      scene.add(mesh)
    })

    // 5. 斜射丁达尔暖光束（双层菲涅尔柔边体积光）
    const inwardDir = sunDir.clone().negate().normalize()
    const beamQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), inwardDir)
    const beamLen = 5.8
    const beamMats: THREE.ShaderMaterial[] = []

    const addBeam = (rTop: number, rBot: number, intensity: number, colorHex: string) => {
      const geo = track(new THREE.CylinderGeometry(rTop, rBot, beamLen, 32, 1, true))
      geo.scale(1.05, 1.0, 0.78)
      const mat = track(
        new THREE.ShaderMaterial({
          vertexShader: BEAM_VERT,
          fragmentShader: BEAM_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uIntensity: { value: intensity },
            uColor: { value: new THREE.Color(colorHex) },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.FrontSide,
        })
      )
      beamMats.push(mat)
      const mesh = new THREE.Mesh(geo, mat)
      const anchor = new THREE.Vector3(winX, 2.38, -0.05)
      mesh.position.copy(anchor).addScaledVector(inwardDir, beamLen * 0.48)
      mesh.quaternion.copy(beamQuat)
      mesh.renderOrder = 4
      scene.add(mesh)
    }
    addBeam(1.06, 1.62, 0.138, '#ffdfa8')
    addBeam(0.60, 1.00, 0.098, '#fff0cc')

    // 6. 漂浮金色微尘粒子
    const dustCount = 220
    const dustPos = new Float32Array(dustCount * 3)
    const dustScale = new Float32Array(dustCount)
    const dustPhase = new Float32Array(dustCount)
    const dustSpeed = new Float32Array(dustCount)
    let seed = 3137
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = -2.2 + rand() * 4.4
      dustPos[i * 3 + 1] = 0.4 + rand() * 3.2
      dustPos[i * 3 + 2] = 0.25 + rand() * 3.4
      dustScale[i] = 0.012 + rand() * 0.024
      dustPhase[i] = rand() * Math.PI * 2
      dustSpeed[i] = 0.22 + rand() * 0.34
    }
    const dustGeo = track(new THREE.BufferGeometry())
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    dustGeo.setAttribute('aScale', new THREE.BufferAttribute(dustScale, 1))
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1))
    dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(dustSpeed, 1))
    const dustMat = track(
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERT,
        fragmentShader: DUST_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uDpr: { value: dpr },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
    const dustPoints = new THREE.Points(dustGeo, dustMat)
    dustPoints.renderOrder = 5
    scene.add(dustPoints)

    // 7. 物理灯光：午后金色斜射太阳主光（2048 柔影）+ 暖橡木反弹环境光
    const sunLight = new THREE.DirectionalLight('#ffd394', 4.2)
    sunLight.position.copy(sunDir).multiplyScalar(14)
    sunLight.target.position.set(-0.6, 1.1, 1.4)
    sunLight.castShadow = true
    sunLight.shadow.mapSize.set(2048, 2048)
    sunLight.shadow.camera.left = -5.5
    sunLight.shadow.camera.right = 5.5
    sunLight.shadow.camera.top = 5.5
    sunLight.shadow.camera.bottom = -4.5
    sunLight.shadow.camera.near = 2
    sunLight.shadow.camera.far = 26
    sunLight.shadow.bias = -0.00025
    sunLight.shadow.normalBias = 0.02
    sunLight.shadow.radius = 2.4
    scene.add(sunLight)
    scene.add(sunLight.target)

    const hemi = new THREE.HemisphereLight('#fff2dc', '#9b7148', 0.85)
    scene.add(hemi)

    const warmBounce = new THREE.DirectionalLight('#ffcf92', 0.55)
    warmBounce.position.set(1.5, -4, 3.5)
    scene.add(warmBounce)

    // 8. 鼠标柔和 3D 视差监听 + 自适应窗口尺寸
    const targetMouse = { x: 0, y: 0 }
    const smoothMouse = { x: 0, y: 0 }

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return
      targetMouse.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2
      targetMouse.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2
    }

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth
      const h = Math.max(container.clientHeight || window.innerHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('resize', onResize)

    // 9. 轻量化渲染循环（页面隐藏或 Hero 退出时自动挂起零消耗）
    let rafId = 0
    const clock = new THREE.Clock()

    const animate = () => {
      rafId = window.requestAnimationFrame(animate)
      if (document.hidden || pausedRef.current) return

      const dt = Math.min(clock.getDelta(), 0.05)
      const t = reducedMotion ? 0 : clock.elapsedTime

      for (const m of curtainMats) m.uniforms.uTime.value = t
      for (const m of beamMats) m.uniforms.uTime.value = t
      dustMat.uniforms.uTime.value = t

      // 丝滑鼠标微视差 + 极轻呼吸悬浮
      const k = 1 - Math.exp(-dt * 4.5)
      smoothMouse.x += (targetMouse.x - smoothMouse.x) * k
      smoothMouse.y += (targetMouse.y - smoothMouse.y) * k

      const breathY = reducedMotion ? 0 : Math.sin(t * 0.35) * 0.022
      camera.position.set(
        baseCamPos.x + smoothMouse.x * 0.26,
        baseCamPos.y - smoothMouse.y * 0.13 + breathY,
        baseCamPos.z
      )
      camera.lookAt(
        baseLookAt.x + smoothMouse.x * 0.08,
        baseLookAt.y - smoothMouse.y * 0.05,
        baseLookAt.z
      )

      renderer.render(scene, camera)
    }
    animate()

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('resize', onResize)
      for (const item of disposables) {
        item.dispose()
      }
      renderer.dispose()
      renderer.forceContextLoss()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [periodId])

  return <div ref={hostRef} className="hero-3d-canvas" aria-hidden="true" />
}

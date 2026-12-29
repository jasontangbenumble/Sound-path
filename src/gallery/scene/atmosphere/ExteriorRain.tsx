import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { ARCH_WINDOWS, GALLERY } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'

const GLASS_RAIN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const GLASS_RAIN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  // 优雅纤细的玻璃滑落雨丝与微凝水珠
  float rainLayer(vec2 uv, float cols, float speed, float seed) {
    vec2 g = vec2(uv.x * cols, uv.y * cols * 0.28);
    float colId = floor(g.x);
    float colRand = hash12(vec2(colId, seed));
    float yShift = uTime * speed * (0.65 + colRand * 0.65) + colRand * 17.0;
    vec2 cell = vec2(fract(g.x) - 0.5, fract(g.y + yShift));

    // 水滴下落时的轻微蛇形轨迹
    float wiggle = sin((g.y + yShift) * 6.2831 + colRand * 9.0) * 0.08;
    float dx = abs(cell.x - wiggle);

    // 头部明亮圆珠 + 细长柔和拖尾
    float headY = 0.18;
    float head = smoothstep(0.11, 0.02, length(vec2(dx * 1.4, (cell.y - headY) * 2.4)));
    float trailMask = smoothstep(headY, headY + 0.03, cell.y) * smoothstep(0.95, headY + 0.08, cell.y);
    float trail = smoothstep(0.05, 0.008, dx) * trailMask * 0.42;

    float isDropVisible = step(0.32, hash12(vec2(colId, floor(g.y + yShift) + seed)));
    return (head + trail) * isDropVisible;
  }

  void main() {
    float r1 = rainLayer(vUv, 18.0, 0.42, 1.7);
    float r2 = rainLayer(vUv + vec2(0.37, 0.11), 29.0, 0.28, 4.3) * 0.68;

    // 极轻雾气微霜感
    float mist = 0.055;
    float glint = clamp(r1 + r2, 0.0, 1.0);

    vec3 col = mix(vec3(0.76, 0.84, 0.92), vec3(0.96, 0.98, 1.0), glint);
    float alpha = mist + glint * 0.34;
    gl_FragColor = vec4(col, alpha);
  }
`

/**
 * 阴雨午后专属：窗外真实飘落细雨丝 + 三联拱形窗玻璃上的流动雨痕
 */
export function ExteriorRain() {
  const lightingMood = useGalleryStore((s) => s.lightingMood)
  const streaksRef = useRef<THREE.LineSegments>(null)

  const dropCount = 360

  // 1. 窗外飘落雨丝 LineSegments 几何与速度数据
  const { lineGeo, speeds, basePositions } = useMemo(() => {
    const positions = new Float32Array(dropCount * 2 * 3)
    const spds = new Float32Array(dropCount)
    const bases = new Float32Array(dropCount * 3)

    let seed = 8831
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    for (let i = 0; i < dropCount; i++) {
      const x = 5.45 + rand() * 7.8
      const y = rand() * 5.6
      const z = -7.2 + rand() * 14.4
      bases[i * 3] = x
      bases[i * 3 + 1] = y
      bases[i * 3 + 2] = z
      spds[i] = 5.4 + rand() * 3.4

      const len = 0.24 + rand() * 0.2
      // 雨丝顶部与底部（略带午后微风斜度）
      positions[i * 6] = x
      positions[i * 6 + 1] = y
      positions[i * 6 + 2] = z
      positions[i * 6 + 3] = x - 0.03
      positions[i * 6 + 4] = y - len
      positions[i * 6 + 5] = z + 0.055
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return { lineGeo: geo, speeds: spds, basePositions: bases }
  }, [])

  // 2. 贴合三联拱形玻璃形状的流动雨痕着色器
  const { archRainGeo, glassRainMat } = useMemo(() => {
    const hw = ARCH_WINDOWS.HALF_WIDTH - 0.025
    const sillY = ARCH_WINDOWS.SILL_HEIGHT + 0.02
    const springY = ARCH_WINDOWS.SPRING_HEIGHT
    const archR = ARCH_WINDOWS.ARCH_RADIUS - 0.025

    const shape = new THREE.Shape()
    shape.moveTo(-hw, sillY)
    shape.lineTo(hw, sillY)
    shape.lineTo(hw, springY)
    shape.absarc(0, springY, archR, 0, Math.PI, false)
    shape.closePath()

    const geo = new THREE.ShapeGeometry(shape, 32)
    // 归一化 UV 到 [0, 1] 供雨痕列网格采样
    const posAttr = geo.attributes.position
    const uvAttr = new Float32Array(posAttr.count * 2)
    const minY = sillY
    const totalH = springY + archR - sillY
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr[i * 2] = (posAttr.getX(i) + hw) / (hw * 2)
      uvAttr[i * 2 + 1] = (posAttr.getY(i) - minY) / totalH
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvAttr, 2))

    const mat = new THREE.ShaderMaterial({
      vertexShader: GLASS_RAIN_VERTEX,
      fragmentShader: GLASS_RAIN_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    return { archRainGeo: geo, glassRainMat: mat }
  }, [])

  useOwnedResources(lineGeo)
  useOwnedResources(archRainGeo)
  useOwnedResources(glassRainMat)

  const matRef = useRef(glassRainMat)
  matRef.current = glassRainMat

  useFrame(({ clock }, delta) => {
    if (lightingMood !== 'rainy') return
    const dt = Math.min(delta, 0.05)
    matRef.current.uniforms.uTime.value = clock.getElapsedTime()

    if (streaksRef.current) {
      const posAttr = streaksRef.current.geometry.attributes.position as THREE.BufferAttribute
      const arr = posAttr.array as Float32Array
      for (let i = 0; i < dropCount; i++) {
        let y = basePositions[i * 3 + 1] - speeds[i] * dt
        if (y < -0.2) y += 5.8
        basePositions[i * 3 + 1] = y

        const x = basePositions[i * 3]
        const z = basePositions[i * 3 + 2]
        const len = 0.28
        arr[i * 6] = x
        arr[i * 6 + 1] = y
        arr[i * 6 + 2] = z
        arr[i * 6 + 3] = x - 0.032
        arr[i * 6 + 4] = y - len
        arr[i * 6 + 5] = z + 0.055
      }
      posAttr.needsUpdate = true
    }
  })

  if (lightingMood !== 'rainy') return null

  const glassX = GALLERY.HALF_W + ARCH_WINDOWS.FRAME_OFFSET_X + 0.032

  return (
    <group name="exterior-rain-atmosphere">
      {/* 1. 窗外飘落细雨丝 */}
      <lineSegments ref={streaksRef} geometry={lineGeo} renderOrder={2}>
        <lineBasicMaterial color="#d2e0ed" transparent opacity={0.34} depthWrite={false} />
      </lineSegments>

      {/* 2. 三联拱窗玻璃表面流动雨痕 */}
      {ARCH_WINDOWS.BAY_CENTERS_Z.map((bayZ, idx) => (
        <mesh
          key={idx}
          geometry={archRainGeo}
          material={glassRainMat}
          position={[glassX, 0, bayZ]}
          rotation={[0, -Math.PI / 2, 0]}
          renderOrder={2}
        />
      ))}
    </group>
  )
}

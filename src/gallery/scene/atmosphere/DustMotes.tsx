import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

const DUST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;

  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec3 p = position;

    // 缓慢失重的午后浮尘热对流飘动
    float t = uTime * aSpeed + aPhase;
    p.x += sin(t * 0.65 + aPhase) * 0.14;
    p.y += sin(t * 0.48 + aPhase * 1.3) * 0.11 + cos(t * 0.25) * 0.05;
    p.z += cos(t * 0.58 + aPhase * 0.7) * 0.14;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // 靠近右侧阳光区 (+X) 的微尘更明亮金黄，暗区更柔和克制
    float sunZone = smoothstep(-2.4, 3.6, p.x) * smoothstep(0.15, 1.2, p.y) * smoothstep(3.9, 2.8, p.y);
    float twinkle = 0.55 + 0.45 * sin(uTime * 1.15 + aPhase * 3.1);
    float distFade = smoothstep(12.0, 2.2, -mvPos.z);

    vAlpha = (0.16 + 0.52 * sunZone) * twinkle * distFade;
    vWarmth = sunZone;

    gl_PointSize = clamp((aScale * uPixelRatio * 240.0) / max(-mvPos.z, 0.5), 1.5, 14.0);
  }
`

const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float r = length(centered);
    if (r > 0.5) discard;

    // 柔和散景光斑衰减
    float bokeh = pow(max(1.0 - r * 2.0, 0.0001), 2.1);
    vec3 coolDust = vec3(0.96, 0.91, 0.83);
    vec3 goldDust = vec3(1.0, 0.89, 0.68);
    vec3 color = mix(coolDust, goldDust, vWarmth);

    gl_FragColor = vec4(color, bokeh * vAlpha);
  }
`

/**
 * 漂浮于午后阳光光束中的细腻微尘粒子
 */
export function DustMotes({ count = 260 }: { count?: number }) {
  const materialRef = useRef<THREE.ShaderMaterial>(null)

  const { geometry, material } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const scales = new Float32Array(count)
    const phases = new Float32Array(count)
    const speeds = new Float32Array(count)

    // 确定性伪随机，保证渲染稳定一致
    let seed = 4219
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    for (let i = 0; i < count; i++) {
      // 75% 集中在右侧拱窗到中庭的光束带，25% 柔和散布于全馆
      const inSunBand = i < count * 0.75
      const x = inSunBand ? -1.4 + rand() * 5.6 : -3.9 + rand() * 8.0
      const y = 0.32 + rand() * 3.35
      const z = -5.1 + rand() * 10.2

      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z

      scales[i] = 0.012 + rand() * 0.026
      phases[i] = rand() * Math.PI * 2
      speeds[i] = 0.22 + rand() * 0.36
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1))

    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    return { geometry: geo, material: mat }
  }, [count])

  useOwnedResources(geometry)
  useOwnedResources(material)

  useFrame(({ clock }) => {
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value = clock.getElapsedTime()
    }
  })

  return (
    <points name="sunlit-dust-motes" geometry={geometry} renderOrder={5}>
      <primitive object={material} ref={materialRef} attach="material" />
    </points>
  )
}

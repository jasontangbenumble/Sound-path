import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { ARCH_WINDOWS, GALLERY, computeSunPosition } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'

const GODRAY_VERTEX_SHADER = /* glsl */ `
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

const GODRAY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uSeed;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // 强菲涅尔边缘消隐：确保从任意角度看都不会看到体积光柱的几何硬边
    float viewEdge = pow(max(abs(dot(N, V)), 0.0001), 1.85);

    // 沿光束行进方向衰减：vUv.y = 1.0 在窗洞入口，0.0 在室内远端
    float axialFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
    axialFade = pow(max(axialFade, 0.0001), 1.35);

    // 柔和模拟窗格切分出的细腻光丝与微尘波动
    float rays = 0.76 + 0.24 * sin(vUv.x * 18.8495 + uSeed) * sin(vUv.x * 6.2831 - uTime * 0.14);
    float shimmer = 0.90 + 0.10 * sin(vUv.y * 7.5 - uTime * 0.35 + uSeed * 2.0);

    // 防止光束向下穿出地板或向上穿出顶板
    float floorClip = smoothstep(0.02, 0.55, vWorldPos.y);
    float ceilClip = smoothstep(4.15, 3.55, vWorldPos.y);

    float alpha = viewEdge * axialFade * rays * shimmer * floorClip * ceilClip * uIntensity;
    if (alpha < 0.001) discard;

    gl_FragColor = vec4(uColor, alpha);
  }
`

/**
 * 午后穿窗体积光束（God Rays）
 * 严格对齐太阳方向矢量，从三联拱形窗斜射入室，呈现治愈朦胧的丁达尔丁香暖光束。
 */
export function VolumetricSunbeams() {
  const showGodRays = useGalleryStore((s) => s.showGodRays)
  const cameraMode = useGalleryStore((s) => s.cameraMode)
  const lightingMood = useGalleryStore((s) => s.lightingMood)
  const sunElevation = useGalleryStore((s) => s.sunElevation)
  const sunAzimuth = useGalleryStore((s) => s.sunAzimuth)

  // 光束前进方向（由太阳射入室内）
  const { beamQuat, inwardDir } = useMemo(() => {
    const sunPos = computeSunPosition(sunElevation, sunAzimuth)
    const dir = sunPos.clone().negate().normalize()
    // CylinderGeometry 默认局部 -Y 指向前进方向（vUv.y = 1 在 +Y 窗洞端，0 在 -Y 室内端）
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
    return { beamQuat: quat, inwardDir: dir }
  }, [sunElevation, sunAzimuth])

  const beamLength = 6.9

  // 双层嵌套柔焦光束（外层大柔光 + 内层细腻暖芯）
  const outerGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.95, 1.42, beamLength, 32, 1, true)
    geo.scale(0.82, 1.0, 1.18) // 适配拱形窗的竖向长比例
    return geo
  }, [])

  const innerGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.55, 0.88, beamLength * 0.88, 28, 1, true)
    geo.scale(0.75, 1.0, 1.05)
    return geo
  }, [])

  const outerMats = useMemo(
    () =>
      ARCH_WINDOWS.BAY_CENTERS_Z.map(
        (_, i) =>
          new THREE.ShaderMaterial({
            vertexShader: GODRAY_VERTEX_SHADER,
            fragmentShader: GODRAY_FRAGMENT_SHADER,
            uniforms: {
              uTime: { value: 0 },
              uColor: { value: new THREE.Color('#ffdfa8') },
              uIntensity: { value: 0.088 },
              uSeed: { value: i * 1.9 + 0.5 },
            },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.FrontSide,
          })
      ),
    []
  )

  const innerMats = useMemo(
    () =>
      ARCH_WINDOWS.BAY_CENTERS_Z.map(
        (_, i) =>
          new THREE.ShaderMaterial({
            vertexShader: GODRAY_VERTEX_SHADER,
            fragmentShader: GODRAY_FRAGMENT_SHADER,
            uniforms: {
              uTime: { value: 0 },
              uColor: { value: new THREE.Color('#fff0cc') },
              uIntensity: { value: 0.068 },
              uSeed: { value: i * 2.7 + 3.1 },
            },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.FrontSide,
          })
      ),
    []
  )

  useOwnedResources(outerGeo)
  useOwnedResources(innerGeo)
  useOwnedResources(outerMats)
  useOwnedResources(innerMats)

  const allMatsRef = useRef([...outerMats, ...innerMats])
  allMatsRef.current = [...outerMats, ...innerMats]

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    for (const m of allMatsRef.current) {
      m.uniforms.uTime.value = t
    }
  })

  // 俯瞰模式、阴雨午后或静谧夜晚时自动关闭穿窗太阳体积光束
  if (!showGodRays || cameraMode === 'overview' || lightingMood !== 'afternoon') return null

  return (
    <group name="volumetric-sunbeams">
      {ARCH_WINDOWS.BAY_CENTERS_Z.map((bayZ, idx) => {
        // 锚点位于拱窗中上部玻璃内侧，沿 inwardDir 延伸一半光束长度作为圆柱中心
        const anchor = new THREE.Vector3(GALLERY.HALF_W + 0.05, 2.38, bayZ)
        const centerOuter = anchor.clone().addScaledVector(inwardDir, beamLength * 0.5)
        const centerInner = anchor.clone().addScaledVector(inwardDir, beamLength * 0.44)

        return (
          <group key={idx}>
            <mesh
              geometry={outerGeo}
              material={outerMats[idx]}
              position={centerOuter}
              quaternion={beamQuat}
              renderOrder={4}
            />
            <mesh
              geometry={innerGeo}
              material={innerMats[idx]}
              position={centerInner}
              quaternion={beamQuat}
              renderOrder={4}
            />
          </group>
        )
      })}
    </group>
  )
}

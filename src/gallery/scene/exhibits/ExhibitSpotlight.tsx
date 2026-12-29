import { useOwnedResources } from '../../assets/useOwnedResources'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CEILING } from '../constants'
import { computeFrameDimensions, type ExhibitItem } from '../../exhibits/types'
import { getWallQuaternion } from '../../exhibits/wallSurfaces'
import { useGalleryStore } from '../../store/useGalleryStore'

const WALL_WASH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const WALL_WASH_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    // 顶部略亮、向画作中心与下方柔和散开的扇形美术馆射灯洗墙光晕
    vec2 p = vUv - vec2(0.5, 0.56);
    p.x *= 1.18;
    p.y *= 0.86;
    float d = length(p);
    float core = exp(-d * d * 7.5);
    float upperSoft = smoothstep(0.0, 0.92, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float alpha = core * upperSoft * uIntensity;
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`

interface ExhibitSpotlightProps {
  exhibit: ExhibitItem
  /** 是否分配实时动态 SpotLight（前 6 幅核心/最近编辑作品分配物理 SpotLight，其余叠加柔和洗墙光晕保证 60FPS） */
  enableRealLight: boolean
}

/**
 * 画作专属自动聚光灯组件：
 * 每次挂画或移动后，自动在画作正上方轨道标高 (3.85m) 精准生成物理射灯灯头 + 柔和暖光聚光灯 + 洗墙光晕，
 * 精准打亮画框、厚卡纸切口与相纸画面。
 */
export function ExhibitSpotlight({ exhibit, enableRealLight }: ExhibitSpotlightProps) {
  const cameraMode = useGalleryStore((s) => s.cameraMode)
  const spotlightsEnabled = useGalleryStore((s) => s.spotlightsEnabled)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const spotRef = useRef<THREE.SpotLight>(null)

  const dims = useMemo(
    () => computeFrameDimensions(exhibit.sizePreset, exhibit.aspectRatio, exhibit.scale),
    [exhibit.sizePreset, exhibit.aspectRatio, exhibit.scale]
  )

  const { fixturePos, fixtureQuat, targetObj, wallQuat, washPos } = useMemo(() => {
    const pos = new THREE.Vector3(...exhibit.position)
    const norm = new THREE.Vector3(...exhibit.normal).normalize()

    // 聚光灯位于画作正前方 1.12m、吊顶射灯轨道标高 3.85m
    const fPos = new THREE.Vector3(
      pos.x + norm.x * 1.12,
      CEILING.TRACK_Y,
      pos.z + norm.z * 1.12
    )
    const aimDir = pos.clone().sub(fPos).normalize()
    const fQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), aimDir)

    const target = new THREE.Object3D()
    target.position.copy(pos)

    // 墙面柔和洗墙光晕位置（贴近墙面 4mm，略高于画心）
    const wPos = pos
      .clone()
      .addScaledVector(norm, 0.004)
      .add(new THREE.Vector3(0, dims.outerH * 0.12, 0))

    return {
      fixturePos: fPos,
      fixtureQuat: fQuat,
      targetObj: target,
      wallQuat: getWallQuaternion(exhibit.normal),
      washPos: wPos,
    }
  }, [exhibit.position, exhibit.normal, dims.outerH])

  useEffect(() => {
    if (spotRef.current) {
      spotRef.current.target = targetObj
    }
  }, [targetObj, enableRealLight, spotlightsEnabled])

  const washMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: WALL_WASH_VERTEX,
        fragmentShader: WALL_WASH_FRAGMENT,
        uniforms: {
          uColor: { value: new THREE.Color('#ffe8c4') },
          uIntensity: { value: 0.075 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  )

  useOwnedResources(washMaterial)

  const showCeilingFixture = cameraMode !== 'overview'
  const spotAngle = THREE.MathUtils.clamp(
    Math.atan2(Math.max(dims.outerW, dims.outerH) * 0.72, 2.55),
    0.26,
    0.58
  )
  // 阴雨午后与静谧夜晚自动提升画作专属暖光聚焦感，营造温馨/夜场美术馆高光层次
  const moodSpotIntensity =
    lightingMood === 'night' ? 9.6 : lightingMood === 'rainy' ? 7.6 : 5.2
  const moodSpotColor =
    lightingMood === 'night' ? '#ffd088' : lightingMood === 'rainy' ? '#ffd89a' : '#ffe5be'

  useEffect(() => {
    washMaterial.uniforms.uIntensity.value =
      lightingMood === 'night' ? 0.14 : lightingMood === 'rainy' ? 0.1 : 0.075
  }, [lightingMood, washMaterial])

  return (
    <group name={`exhibit-spotlight-${exhibit.id}`}>
      <primitive object={targetObj} />

      {/* 1. 自动在画作正上方生成的专属美术馆聚光灯头（俯瞰切顶模式下自动隐藏） */}
      {showCeilingFixture && (
        <group position={fixturePos}>
          {/* 顶部连接吊杆 */}
          <mesh position={[0, (4.2 - CEILING.TRACK_Y) / 2, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 4.2 - CEILING.TRACK_Y, 8]} />
            <meshStandardMaterial color="#2b2520" metalness={0.72} roughness={0.36} />
          </mesh>
          {/* 迷你吸顶底座 */}
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 0.022, 16]} />
            <meshStandardMaterial color="#26211d" metalness={0.7} roughness={0.38} />
          </mesh>
          {/* 精准对准画心的可调灯筒 */}
          <group position={[0, -0.04, 0]} quaternion={fixtureQuat}>
            <mesh castShadow>
              <cylinderGeometry args={[0.03, 0.033, 0.125, 18]} />
              <meshStandardMaterial color="#2b2520" metalness={0.75} roughness={0.34} />
            </mesh>
            <mesh position={[0, -0.062, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.031, 0.003, 8, 20]} />
              <meshStandardMaterial color="#8f7252" metalness={0.86} roughness={0.28} />
            </mesh>
            <mesh position={[0, -0.056, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.022, 16]} />
              <meshStandardMaterial
                color={spotlightsEnabled ? '#fff6e3' : '#3a342e'}
                emissive={spotlightsEnabled ? '#ffdb9e' : '#000000'}
                emissiveIntensity={spotlightsEnabled ? 3.2 : 0}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* 2. 专属柔和聚光灯打亮画作（不投重阴影确保 60FPS，柔和显色指数感） */}
      {spotlightsEnabled && enableRealLight && (
        <spotLight
          ref={spotRef}
          position={[fixturePos.x, fixturePos.y - 0.09, fixturePos.z]}
          target={targetObj}
          color={moodSpotColor}
          intensity={moodSpotIntensity}
          distance={6.4}
          angle={spotAngle}
          penumbra={0.9}
          decay={1.82}
        />
      )}

      {/* 3. 美术馆墙面扇形柔和洗墙微光（让每一幅画作周围都拥有温润聚光氛围） */}
      {spotlightsEnabled && (
        <mesh
          position={washPos}
          quaternion={wallQuat}
          material={washMaterial}
          renderOrder={1}
        >
          <planeGeometry args={[dims.outerW * 1.95, dims.outerH * 2.15]} />
        </mesh>
      )}
    </group>
  )
}

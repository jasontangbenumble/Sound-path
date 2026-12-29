import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { ASSET_MANIFEST } from '../../assets/assetManifest'
import { CENTRAL_WALL, SUN_CONFIG, computeSunPosition } from '../constants'
import { useGalleryStore, type LightingMood } from '../../store/useGalleryStore'
import { AfternoonSkyDome } from './AfternoonSkyDome'
import { ExteriorRain } from './ExteriorRain'

interface MoodLightPreset {
  sunColor: THREE.Color
  sunIntensity: number
  shadowRadius: number
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  hemiIntensity: number
  floorBounceColor: THREE.Color
  floorBounceIntensity: number
  windowFillColor: THREE.Color
  windowFillIntensity: number
  coveBounceColor: THREE.Color
  coveBounceIntensity: number
  spotColor: THREE.Color
  spotBaseIntensity: number
  envIntensity: number
}

const MOOD_PRESETS: Record<LightingMood, MoodLightPreset> = {
  afternoon: {
    sunColor: new THREE.Color('#ffd396'),
    sunIntensity: 4.65,
    shadowRadius: 1.9,
    hemiSky: new THREE.Color('#fff5e4'),
    hemiGround: new THREE.Color('#c09362'),
    hemiIntensity: 0.78,
    floorBounceColor: new THREE.Color('#ffd5a0'),
    floorBounceIntensity: 0.62,
    windowFillColor: new THREE.Color('#ffebd0'),
    windowFillIntensity: 0.68,
    coveBounceColor: new THREE.Color('#ffe4be'),
    coveBounceIntensity: 0.42,
    spotColor: new THREE.Color('#ffe2b8'),
    spotBaseIntensity: 7.4,
    envIntensity: 0.45,
  },
  rainy: {
    // 窗外阴雨冷银灰散射 vs 室内更暖、更温馨的蜂蜜琥珀灯带与射灯
    sunColor: new THREE.Color('#aec4da'),
    sunIntensity: 1.35,
    shadowRadius: 3.6,
    hemiSky: new THREE.Color('#bfd1e0'),
    hemiGround: new THREE.Color('#9a7048'),
    hemiIntensity: 0.5,
    floorBounceColor: new THREE.Color('#f0c28c'),
    floorBounceIntensity: 0.34,
    windowFillColor: new THREE.Color('#b8cee2'),
    windowFillIntensity: 0.64,
    coveBounceColor: new THREE.Color('#ffc97d'),
    coveBounceIntensity: 0.72,
    spotColor: new THREE.Color('#ffd18c'),
    spotBaseIntensity: 11.2,
    envIntensity: 0.26,
  },
  night: {
    // 静谧美术馆夜场：窗外微弱冷月勾勒拱窗，室内全靠回字形暗藏灯带与聚焦画作射灯营造戏剧温馨感
    sunColor: new THREE.Color('#6b88bd'),
    sunIntensity: 0.28,
    shadowRadius: 3.2,
    hemiSky: new THREE.Color('#1d2a42'),
    hemiGround: new THREE.Color('#2d1f13'),
    hemiIntensity: 0.16,
    floorBounceColor: new THREE.Color('#8f6036'),
    floorBounceIntensity: 0.14,
    windowFillColor: new THREE.Color('#4a6696'),
    windowFillIntensity: 0.12,
    coveBounceColor: new THREE.Color('#ffc470'),
    coveBounceIntensity: 0.88,
    spotColor: new THREE.Color('#ffcf86'),
    spotBaseIntensity: 10.6,
    envIntensity: 0.09,
  },
}

/**
 * 拾光记忆馆 · 三重时间光影氛围物理光照系统
 * 支持在「午后暖阳」「阴雨午后」「静谧夜晚」间丝滑实时插值过渡
 */
export function GalleryLighting() {
  const sunElevation = useGalleryStore((s) => s.sunElevation)
  const sunAzimuth = useGalleryStore((s) => s.sunAzimuth)
  const spotlightsEnabled = useGalleryStore((s) => s.spotlightsEnabled)
  const coveLightEnabled = useGalleryStore((s) => s.coveLightEnabled)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const sunLightRef = useRef<THREE.DirectionalLight>(null)
  const hemiLightRef = useRef<THREE.HemisphereLight>(null)
  const floorBounceRef = useRef<THREE.DirectionalLight>(null)
  const windowFillRef = useRef<THREE.DirectionalLight>(null)
  const coveBounceRef = useRef<THREE.DirectionalLight>(null)

  const spotNorthRef = useRef<THREE.SpotLight>(null)
  const spotWestRef = useRef<THREE.SpotLight>(null)
  const spotCentralFrontRef = useRef<THREE.SpotLight>(null)
  const spotCentralBackRef = useRef<THREE.SpotLight>(null)

  const sunTarget = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.copy(SUN_CONFIG.TARGET)
    return o
  }, [])

  const spotTargets = useMemo(() => {
    const make = (x: number, y: number, z: number) => {
      const o = new THREE.Object3D()
      o.position.set(x, y, z)
      return o
    }
    return {
      northWall: make(0, 1.68, -5.95),
      leftWall: make(-4.45, 1.7, -0.2),
      centralFront: make(CENTRAL_WALL.CENTER_X, 1.6, CENTRAL_WALL.CENTER_Z + 0.19),
      centralBack: make(CENTRAL_WALL.CENTER_X, 1.6, CENTRAL_WALL.CENTER_Z - 0.19),
    }
  }, [])

  const sunPosition = useMemo(
    () => computeSunPosition(sunElevation, sunAzimuth),
    [sunElevation, sunAzimuth]
  )

  useEffect(() => {
    if (sunLightRef.current) {
      sunLightRef.current.target = sunTarget
      sunLightRef.current.shadow.camera.updateProjectionMatrix()
    }
  }, [sunTarget, sunPosition])

  // 午后模式下根据太阳仰角微调色温
  const afternoonSunTint = useMemo(() => {
    const t = THREE.MathUtils.clamp((sunElevation - 16) / 28, 0, 1)
    return new THREE.Color('#ffc47d').lerp(new THREE.Color('#ffe5be'), t)
  }, [sunElevation])

  // 每帧按帧率无关指数平滑丝滑过渡三种时间光影氛围（约 0.6s 完成）
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.6)
    const k = 1 - Math.exp(-dt * 6.5)
    const preset = MOOD_PRESETS[lightingMood]
    const targetSunColor = lightingMood === 'afternoon' ? afternoonSunTint : preset.sunColor

    if (sunLightRef.current) {
      sunLightRef.current.color.lerp(targetSunColor, k)
      sunLightRef.current.intensity = THREE.MathUtils.lerp(
        sunLightRef.current.intensity,
        preset.sunIntensity,
        k
      )
      sunLightRef.current.shadow.radius = THREE.MathUtils.lerp(
        sunLightRef.current.shadow.radius,
        preset.shadowRadius,
        k
      )
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.lerp(preset.hemiSky, k)
      hemiLightRef.current.groundColor.lerp(preset.hemiGround, k)
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(
        hemiLightRef.current.intensity,
        preset.hemiIntensity,
        k
      )
    }
    if (floorBounceRef.current) {
      floorBounceRef.current.color.lerp(preset.floorBounceColor, k)
      floorBounceRef.current.intensity = THREE.MathUtils.lerp(
        floorBounceRef.current.intensity,
        preset.floorBounceIntensity,
        k
      )
    }
    if (windowFillRef.current) {
      windowFillRef.current.color.lerp(preset.windowFillColor, k)
      windowFillRef.current.intensity = THREE.MathUtils.lerp(
        windowFillRef.current.intensity,
        preset.windowFillIntensity,
        k
      )
    }
    if (coveBounceRef.current) {
      coveBounceRef.current.color.lerp(preset.coveBounceColor, k)
      coveBounceRef.current.intensity = THREE.MathUtils.lerp(
        coveBounceRef.current.intensity,
        coveLightEnabled ? preset.coveBounceIntensity : 0,
        k
      )
    }

    const spots = [
      { ref: spotNorthRef, mult: 1.05 },
      { ref: spotWestRef, mult: 1.08 },
      { ref: spotCentralFrontRef, mult: 0.92 },
      { ref: spotCentralBackRef, mult: 0.96 },
    ]
    for (const s of spots) {
      if (!s.ref.current) continue
      s.ref.current.color.lerp(preset.spotColor, k)
      const targetI = spotlightsEnabled ? preset.spotBaseIntensity * s.mult : 0
      s.ref.current.intensity = THREE.MathUtils.lerp(s.ref.current.intensity, targetI, k)
    }
  })

  const envIntensity = MOOD_PRESETS[lightingMood].envIntensity

  return (
    <group name="gallery-lighting-rig">
      {/* 1. 三氛围动态天空穹顶 + 阴雨窗外雨景 */}
      <AfternoonSkyDome />
      <ExteriorRain />

      {/* 2K 本地 HDRI 仅用于经过 PMREM 预过滤的环境反射 */}
      <Environment
        files={ASSET_MANIFEST.hdri.warmAfternoon.path}
        background={false}
        environmentIntensity={envIntensity}
        environmentRotation={[0, -Math.PI * 0.42, 0]}
      />

      {/* 2. 主室外光：午后暖阳 / 阴雨冷天光 / 静谧月影 */}
      <primitive object={sunTarget} />
      <directionalLight
        ref={sunLightRef}
        position={sunPosition}
        color={afternoonSunTint}
        intensity={4.65}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-9.2}
        shadow-camera-right={9.2}
        shadow-camera-top={7.6}
        shadow-camera-bottom={-7.6}
        shadow-camera-near={4.5}
        shadow-camera-far={38}
        shadow-bias={-0.00022}
        shadow-normalBias={0.022}
        shadow-radius={1.9}
      />

      {/* 3. 环境基光与无阴影广域反弹光 */}
      <hemisphereLight ref={hemiLightRef} args={['#fff5e4', '#c09362', 0.78]} />
      <directionalLight ref={floorBounceRef} position={[6, -7, 1.5]} color="#ffd5a0" intensity={0.62} />
      <directionalLight ref={windowFillRef} position={[14, 4.5, -1.0]} color="#ffebd0" intensity={0.68} />

      {/* 4. 顶部回字形暗藏灯槽间接暖白洗顶补光 */}
      <directionalLight ref={coveBounceRef} position={[-3.5, 9.0, 0.5]} color="#ffe4be" intensity={0.42} />

      {/* 5. 轨道洗墙暖光射灯 */}
      <primitive object={spotTargets.northWall} />
      <primitive object={spotTargets.leftWall} />
      <primitive object={spotTargets.centralFront} />
      <primitive object={spotTargets.centralBack} />

      <spotLight
        ref={spotNorthRef}
        position={[0.0, 3.74, -4.35]}
        target={spotTargets.northWall}
        color="#ffe2b8"
        intensity={8.2}
        distance={10.5}
        angle={0.88}
        penumbra={0.92}
        decay={1.8}
      />
      <spotLight
        ref={spotWestRef}
        position={[-2.8, 3.74, -0.2]}
        target={spotTargets.leftWall}
        color="#ffe2b8"
        intensity={8.5}
        distance={10.5}
        angle={0.92}
        penumbra={0.92}
        decay={1.8}
      />
      <spotLight
        ref={spotCentralFrontRef}
        position={[CENTRAL_WALL.CENTER_X, 3.74, 1.25]}
        target={spotTargets.centralFront}
        color="#ffe4bc"
        intensity={6.8}
        distance={8.5}
        angle={0.84}
        penumbra={0.9}
        decay={1.8}
      />
      <spotLight
        ref={spotCentralBackRef}
        position={[CENTRAL_WALL.CENTER_X, 3.74, -1.95]}
        target={spotTargets.centralBack}
        color="#ffe4bc"
        intensity={7.2}
        distance={8.5}
        angle={0.84}
        penumbra={0.9}
        decay={1.8}
      />
    </group>
  )
}

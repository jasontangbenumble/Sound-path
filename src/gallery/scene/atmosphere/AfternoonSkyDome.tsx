import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { computeSunPosition } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uRainMix;
  uniform float uNightMix;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);
    float h = clamp(dir.y, -0.25, 1.0);

    // --- 1. 午后暖阳天空（16:30 金色斜阳） ---
    vec3 groundWarm = vec3(0.92, 0.84, 0.72);
    vec3 horizonCream = vec3(1.06, 0.90, 0.72);
    vec3 midSky = vec3(0.76, 0.84, 0.92);
    vec3 zenithSky = vec3(0.48, 0.64, 0.82);

    vec3 afternoonCol = mix(horizonCream, midSky, smoothstep(0.0, 0.34, max(h, 0.0)));
    afternoonCol = mix(afternoonCol, zenithSky, smoothstep(0.28, 0.92, max(h, 0.0)));
    afternoonCol = mix(groundWarm, afternoonCol, smoothstep(-0.14, 0.03, h));

    float sunCos = max(dot(dir, sunDir), 0.0);
    float broadGlow = pow(max(sunCos, 0.0001), 4.0) * 0.42;
    float tightHalo = pow(max(sunCos, 0.0001), 36.0) * 0.75;
    float sunDisc = smoothstep(0.9965, 0.9992, sunCos) * 1.15;
    afternoonCol += vec3(1.0, 0.86, 0.64) * (broadGlow + tightHalo) + vec3(1.0, 0.96, 0.86) * sunDisc;
    float horizonBand = exp(-abs(dir.y - 0.02) * 8.5);
    afternoonCol += vec3(0.22, 0.14, 0.07) * horizonBand * (0.45 + 0.55 * pow(max(sunCos, 0.0001), 2.0));

    // --- 2. 阴雨午后天空（线性空间冷银灰雨云，与室内暖光形成治愈冷暖对比） ---
    vec3 rainGround = vec3(0.06, 0.08, 0.10);
    vec3 rainHorizon = vec3(0.24, 0.29, 0.35);
    vec3 rainZenith = vec3(0.08, 0.11, 0.16);
    vec3 rainCol = mix(rainHorizon, rainZenith, smoothstep(0.0, 0.62, max(h, 0.0)));
    rainCol = mix(rainGround, rainCol, smoothstep(-0.15, 0.03, h));

    // 缓慢流动的细密雨云层次
    vec2 cloudUv = dir.xz / max(dir.y + 0.35, 0.22) * 1.6 + vec2(uTime * 0.015, uTime * 0.008);
    float c1 = noise2(cloudUv * 2.2);
    float c2 = noise2(cloudUv * 4.8 + 3.1);
    float clouds = smoothstep(0.22, 0.85, c1 * 0.65 + c2 * 0.35);
    rainCol = mix(rainCol * 0.78, rainCol * 1.18, clouds * smoothstep(-0.02, 0.25, h));

    // --- 3. 静谧夜晚天空（线性空间深邃普鲁士靛蓝星夜 + 清透星点 + 极柔和冷月晕） ---
    vec3 nightGround = vec3(0.002, 0.004, 0.009);
    vec3 nightHorizon = vec3(0.011, 0.024, 0.058);
    vec3 nightZenith = vec3(0.002, 0.005, 0.018);
    vec3 nightCol = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.55, max(h, 0.0)));
    nightCol = mix(nightGround, nightCol, smoothstep(-0.14, 0.04, h));

    // 窗外高空清透星辰微烁
    if (h > 0.03) {
      vec2 starGrid = floor(vec2(atan(dir.z, dir.x) * 56.0, dir.y * 110.0));
      float starRand = hash21(starGrid);
      if (starRand > 0.982) {
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.9 + starRand * 120.0);
        nightCol += vec3(0.42, 0.58, 0.95) * twinkle * smoothstep(0.03, 0.22, h) * 0.72;
      }
    }
    // 淡淡冷月微晕
    vec3 moonDir = normalize(vec3(0.84, 0.34, -0.35));
    float moonCos = max(dot(dir, moonDir), 0.0);
    nightCol += vec3(0.025, 0.048, 0.11) * pow(max(moonCos, 0.0001), 10.0);

    // 丝滑融合当前氛围（安全 HDR 钳制 <= 2.4，绝不触发 Bloom HalfFloat NaN）
    vec3 col = mix(afternoonCol, rainCol, uRainMix);
    col = mix(col, nightCol, uNightMix);
    col = clamp(col, vec3(0.0), vec3(2.4));

    gl_FragColor = vec4(col, 1.0);
  }
`

/**
 * 三氛围动态天空穹顶：午后暖阳 / 阴雨午后 / 静谧夜晚
 * 切换时平滑过渡，严格钳制亮度确保零 Bloom NaN 黑屏。
 */
export function AfternoonSkyDome() {
  const sunElevation = useGalleryStore((s) => s.sunElevation)
  const sunAzimuth = useGalleryStore((s) => s.sunAzimuth)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const sunDir = useMemo(
    () => computeSunPosition(sunElevation, sunAzimuth).normalize(),
    [sunElevation, sunAzimuth]
  )

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0, 1, 0) }, // 首帧及后续帧由 useFrame 同步
          uRainMix: { value: 0 },
          uNightMix: { value: 0 },
          uTime: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    []
  )

  useOwnedResources(material)

  const matRef = useRef(material)
  matRef.current = material

  useFrame(({ clock }, delta) => {
    // 帧率无关的指数平滑：无论 144Hz 还是低帧率环境，都在约 0.6 秒内丝滑完成昼夜/阴雨过渡
    const dt = Math.min(delta, 0.6)
    const speed = 1 - Math.exp(-dt * 6.5)
    const targetRain = lightingMood === 'rainy' ? 1 : 0
    const targetNight = lightingMood === 'night' ? 1 : 0

    const u = matRef.current.uniforms
    u.uSunDir.value.copy(sunDir)
    u.uTime.value = clock.getElapsedTime()
    u.uRainMix.value = THREE.MathUtils.lerp(u.uRainMix.value, targetRain, speed)
    u.uNightMix.value = THREE.MathUtils.lerp(u.uNightMix.value, targetNight, speed)
  })

  return (
    <mesh name="afternoon-sky-dome" scale={72} renderOrder={-10}>
      <sphereGeometry args={[1, 48, 32]} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}

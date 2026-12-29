import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { usePBRTextureSet } from '../../assets/textureLoader'
import { ARCH_WINDOWS, GALLERY, computeSunPosition } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'

const CURTAIN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;
  uniform float uSideSign; // -1.0 或 +1.0，区分每扇窗左右两侧纱帘的内侧飘动边

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPleatShade;

  // 计算单点微风位移与褶皱深度（沿法线 -X 向室内轻轻拂动，严格非负避免穿插窗台与墙面）
  float calcDisplacement(vec2 uv, float t, float phase, float sideSign) {
    // 顶部挂轨完全锚定，越往下摆越松弛飘逸
    float drop = clamp(1.0 - uv.y, 0.0, 1.0);
    float looseness = pow(max(drop, 0.0001), 1.38);

    // 靠窗洞中心的内侧垂边更自由飘动，靠墙侧略微收敛
    float freeEdge = sideSign > 0.0 ? uv.x : (1.0 - uv.x);
    float edgeFactor = mix(0.55, 1.25, smoothstep(0.0, 1.0, freeEdge));

    // 1. 优雅建筑级 S 型蛇形垂帘褶皱（基准抬高至非负区间，绝不向后穿插内凹窗台）
    float pleatFreq = 22.0;
    float pleatDepth = mix(0.044, 0.022, drop);
    float pleats = (0.5 + 0.5 * sin(uv.x * pleatFreq + phase * 1.7)) * pleatDepth;

    // 2. 午后微风缓慢鼓浪（向室内 -X 轻盈拂入）
    float gust1 = sin(t * 0.72 + phase + drop * 2.4 + uv.x * 2.2) * 0.085;
    float gust2 = sin(t * 1.28 + phase * 1.9 - drop * 3.8 + uv.x * 4.5) * 0.030;
    float microFlutter = sin(t * 2.35 + drop * 6.5 + uv.x * 8.0 + phase) * 0.009;
    float baseBillow = (0.068 + 0.028 * sin(t * 0.42 + phase)) * looseness;

    return max(0.0, pleats + (baseBillow + (gust1 + gust2 + microFlutter) * looseness) * edgeFactor);
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    float d0 = calcDisplacement(uv, uTime, uPhaseOffset, uSideSign);
    // 数值偏导重算法线，确保微风褶皱光影丝滑真实
    float eps = 0.015;
    float dx = calcDisplacement(uv + vec2(eps, 0.0), uTime, uPhaseOffset, uSideSign) - d0;
    float dy = calcDisplacement(uv + vec2(0.0, eps), uTime, uPhaseOffset, uSideSign) - d0;

    // 局部平面位于 XY，法线初始朝 +Z（旋转后指向室内 -X）
    pos.z += d0;
    // 伴随风吹产生极微妙的下摆横向轻摆
    float drop = clamp(1.0 - uv.y, 0.0, 1.0);
    pos.x += sin(uTime * 0.65 + uPhaseOffset + drop * 2.2) * 0.026 * pow(max(drop, 0.0001), 1.5);

    vec3 tangentX = normalize(vec3(eps * 0.85, 0.0, dx));
    vec3 tangentY = normalize(vec3(0.0, eps * 3.7, dy));
    vec3 localNormal = normalize(cross(tangentX, tangentY));

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
    vPleatShade = 0.5 + 0.5 * sin(uv.x * 22.0 + uPhaseOffset * 1.7);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

const CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uFabricMap;
  uniform vec3 uSunDir;
  uniform vec3 uBaseColor;
  uniform vec3 uBacklitColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vPleatShade;

  void main() {
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // 高频平铺 2K 真实亚麻编织纹理，放大可清晰看见细腻纱线织纹
    vec2 weaveUv = vUv * vec2(3.6, 14.0);
    vec3 weaveSample = texture2D(uFabricMap, weaveUv).rgb;
    float weaveLuma = dot(weaveSample, vec3(0.299, 0.587, 0.114));
    float threadDetail = mix(0.92, 1.06, weaveLuma);

    // 柔和正面漫射 + 褶皱层次感
    float ndotl = abs(dot(N, L));
    float wrapDiffuse = smoothstep(-0.2, 1.0, dot(N, L) * 0.5 + 0.5);
    float pleatAO = mix(0.84, 1.04, vPleatShade);

    // 真实半透明亚麻逆光透射（午后暖阳穿透轻纱的治愈泛光，严格避免负底数 pow NaN）
    float backlit = pow(max(dot(-V, L), 0.0001), 2.4);
    float sunGrazing = pow(max(1.0 - abs(dot(N, V)), 0.0001), 2.0);
    // 顶部靠窗拱处更明亮，近地面略柔和
    float heightLight = smoothstep(0.0, 0.85, vUv.y);

    vec3 ambientTint = uBaseColor * (0.68 + 0.24 * wrapDiffuse) * pleatAO * threadDetail;
    vec3 translucentGlow = uBacklitColor * (0.38 + 0.56 * backlit + 0.28 * ndotl) * mix(0.78, 1.12, heightLight);
    vec3 rimShimmer = uBacklitColor * sunGrazing * 0.24;

    vec3 finalColor = clamp(ambientTint + translucentGlow * 0.62 + rimShimmer, vec3(0.0), vec3(1.55));

    // 物理菲涅尔透明度：正视轻透飘逸，褶皱掠射角变厚实丝滑
    float fresnel = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0001), 1.65);
    float hemWeight = smoothstep(0.0, 0.04, vUv.y); // 底边加厚车线质感
    float weaveGap = mix(0.92, 1.04, weaveLuma);
    float alpha = clamp(mix(0.46, 0.82, fresnel) * weaveGap * mix(1.12, 1.0, hemWeight), 0.34, 0.86);

    gl_FragColor = vec4(finalColor, alpha);
  }
`

interface CurtainPanelSpec {
  z: number
  phase: number
  sideSign: number
}

/**
 * 随微风轻柔拂动的半透明亚麻纱帘
 * 优雅悬挂于三联落地拱形窗两侧，采用自定义 GLSL 顶点风场 + 2K 真实编织纹理 + 逆光暖透射着色器。
 */
export function SheerCurtains() {
  const fabricTex = usePBRTextureSet('fabric')
  const sunElevation = useGalleryStore((s) => s.sunElevation)
  const sunAzimuth = useGalleryStore((s) => s.sunAzimuth)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const sunDir = useMemo(() => computeSunPosition(sunElevation, sunAzimuth).normalize(), [
    sunElevation,
    sunAzimuth,
  ])

  // 每扇拱窗左右各悬垂一幅半开亚麻纱帘（既勾勒柔和风动层次，又留出中间清晰木格栅阳光投射）
  const panels = useMemo<CurtainPanelSpec[]>(() => {
    const out: CurtainPanelSpec[] = []
    ARCH_WINDOWS.BAY_CENTERS_Z.forEach((bayZ, idx) => {
      // 左侧帘（偏向 -Z 侧窗框）
      out.push({ z: bayZ - 0.86, phase: idx * 2.1 + 0.3, sideSign: 1.0 })
      // 右侧帘（偏向 +Z 侧窗框）
      out.push({ z: bayZ + 0.86, phase: idx * 2.1 + 1.55, sideSign: -1.0 })
    })
    return out
  }, [])

  const panelWidth = 0.84
  const panelHeight = 3.74
  const railY = 3.81
  // 向室内留出 15cm 净空，彻底避开内凹窗台前端挑沿与 12cm 踢脚线
  const curtainX = GALLERY.HALF_W - 0.155

  const planeGeo = useMemo(() => new THREE.PlaneGeometry(panelWidth, panelHeight, 36, 56), [])

  const materials = useMemo(() => {
    return panels.map(
      (p) =>
        new THREE.ShaderMaterial({
          vertexShader: CURTAIN_VERTEX_SHADER,
          fragmentShader: CURTAIN_FRAGMENT_SHADER,
          uniforms: {
            uTime: { value: 0 },
            uPhaseOffset: { value: p.phase },
            uSideSign: { value: p.sideSign },
            uFabricMap: { value: fabricTex.map },
            uSunDir: { value: new THREE.Vector3(0, 1, 0) }, // 首帧及后续帧由 useFrame 同步
            uBaseColor: { value: new THREE.Color('#f7efe2') },
            uBacklitColor: { value: new THREE.Color('#ffe0ad') },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
    )
  }, [panels, fabricTex.map])

  useOwnedResources(planeGeo)
  useOwnedResources(materials)

  const matRefs = useRef(materials)
  matRefs.current = materials

  const targetBaseColor = useMemo(() => {
    if (lightingMood === 'rainy') return new THREE.Color('#9ea7b2')
    if (lightingMood === 'night') return new THREE.Color('#3b3025')
    return new THREE.Color('#f7efe2')
  }, [lightingMood])

  const targetBacklitColor = useMemo(() => {
    if (lightingMood === 'rainy') return new THREE.Color('#8ea2b8')
    if (lightingMood === 'night') return new THREE.Color('#19243a')
    return new THREE.Color('#ffe0ad')
  }, [lightingMood])

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()
    const dt = Math.min(delta, 0.6)
    const k = 1 - Math.exp(-dt * 6.5)
    for (const mat of matRefs.current) {
      mat.uniforms.uTime.value = t
      mat.uniforms.uSunDir.value.copy(sunDir)
      mat.uniforms.uBaseColor.value.lerp(targetBaseColor, k)
      mat.uniforms.uBacklitColor.value.lerp(targetBacklitColor, k)
    }
  })

  return (
    <group name="linen-sheer-curtains">
      {/* 顶部隐蔽式哑光细古铜窗帘静音滑轨（贯通右侧整面窗墙顶部） */}
      <mesh position={[curtainX, railY + 0.035, 0]}>
        <boxGeometry args={[0.028, 0.024, GALLERY.LENGTH - 0.4]} />
        <meshStandardMaterial color="#3c332b" metalness={0.72} roughness={0.38} />
      </mesh>

      {/* 6 幅随午后微风轻摇的半透明亚麻纱帘 */}
      {panels.map((p, idx) => (
        <mesh
          key={idx}
          geometry={planeGeo}
          material={materials[idx]}
          position={[curtainX, railY - panelHeight / 2, p.z]}
          rotation={[0, -Math.PI / 2, 0]}
          renderOrder={3}
        />
      ))}
    </group>
  )
}

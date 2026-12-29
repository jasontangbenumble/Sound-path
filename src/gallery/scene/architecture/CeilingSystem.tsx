import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo } from 'react'
import * as THREE from 'three'
import { applyWorldBoxUVs, usePBRTextureSet } from '../../assets/textureLoader'
import { CEILING, CENTRAL_WALL, GALLERY } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'

interface SpotlightSpec {
  id: string
  position: [number, number, number]
  target: [number, number, number]
}

/**
 * 顶部隐藏式回字形吊顶灯槽（带暖色暗藏灯带） + 哑光古铜炭黑射灯轨道 + 精细物理射灯灯头
 * 在「上帝俯瞰布展视角」下自动隐藏吊顶壳体，清晰呈现全空间平面布局。
 */
export function CeilingSystem() {
  const plasterTex = usePBRTextureSet('plaster')
  const cameraMode = useGalleryStore((s) => s.cameraMode)
  const coveLightEnabled = useGalleryStore((s) => s.coveLightEnabled)
  const spotlightsEnabled = useGalleryStore((s) => s.spotlightsEnabled)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const coveGlowIntensity =
    lightingMood === 'night' ? 3.5 : lightingMood === 'rainy' ? 3.0 : 2.6
  const coveWashOpacity =
    lightingMood === 'night' ? 0.44 : lightingMood === 'rainy' ? 0.34 : 0.28

  const visible = cameraMode !== 'overview'

  const geos = useMemo(() => {
    const W = GALLERY.WIDTH
    const L = GALLERY.LENGTH
    const H = GALLERY.HEIGHT
    const T = GALLERY.WALL_THICKNESS
    const sw = CEILING.SOFFIT_WIDTH
    const dropH = H - CEILING.DROP_HEIGHT // 0.32m

    const iW = W - sw * 2 // 6.76m
    const iL = L - sw * 2 // 9.76m

    const box = (w: number, h: number, d: number) =>
      applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d))

    // 主结构顶板 (y = 4.20m)
    const upperSlab = box(W + T * 2, 0.18, L + T * 2)

    // 回字形外圈吊顶（4 块围合，中央敞开形成灯槽退台）
    const soffitNS = box(W, dropH, sw) // 南北两侧
    const soffitEW = box(sw, dropH, iL) // 东西两侧

    // 回字形内圈遮光挡光沿（上翻 9cm，形成真实隐藏式灯带凹槽）
    const lipThick = 0.045
    const lipH = CEILING.COVE_LIP_HEIGHT
    const lipNS = box(iW + lipThick * 2, lipH, lipThick)
    const lipEW = box(lipThick, lipH, iL)

    // 暗藏灯槽内的暖色柔和光带贴片（用于触发克制 Bloom 与柔光反射）
    const coveGlowNS = new THREE.BoxGeometry(iW + 0.18, 0.022, 0.028)
    const coveGlowEW = new THREE.BoxGeometry(0.028, 0.022, iL + 0.18)

    // 18 盏美术馆级物理射灯布局（精准对准左墙、北主墙及中央双面展墙正反两面）
    const ty = CEILING.TRACK_Y - 0.045
    const list: SpotlightSpec[] = [
      // 北侧主展墙轨道 (z = -4.55) -> 照亮北墙
      { id: 'n1', position: [-2.6, ty, -4.55], target: [-2.6, 1.75, -5.95] },
      { id: 'n2', position: [-0.9, ty, -4.55], target: [-0.9, 1.75, -5.95] },
      { id: 'n3', position: [0.9, ty, -4.55], target: [0.9, 1.75, -5.95] },
      { id: 'n4', position: [2.6, ty, -4.55], target: [2.6, 1.75, -5.95] },

      // 左侧长展墙轨道 (x = -3.10) -> 照亮左墙
      { id: 'w1', position: [-3.1, ty, -3.5], target: [-4.45, 1.72, -3.5] },
      { id: 'w2', position: [-3.1, ty, -1.75], target: [-4.45, 1.72, -1.75] },
      { id: 'w3', position: [-3.1, ty, 0.0], target: [-4.45, 1.72, 0.0] },
      { id: 'w4', position: [-3.1, ty, 1.75], target: [-4.45, 1.72, 1.75] },
      { id: 'w5', position: [-3.1, ty, 3.5], target: [-4.45, 1.72, 3.5] },

      // 中央双面展墙 · 正面（南面）轨道 (z = +1.05)
      { id: 'cs1', position: [-1.45, ty, 1.05], target: [-1.45, 1.65, CENTRAL_WALL.CENTER_Z + 0.2] },
      { id: 'cs2', position: [-0.35, ty, 1.05], target: [-0.35, 1.65, CENTRAL_WALL.CENTER_Z + 0.2] },
      { id: 'cs3', position: [0.75, ty, 1.05], target: [0.75, 1.65, CENTRAL_WALL.CENTER_Z + 0.2] },

      // 中央双面展墙 · 背面（北面）轨道 (z = -1.75)
      { id: 'cn1', position: [-1.45, ty, -1.75], target: [-1.45, 1.65, CENTRAL_WALL.CENTER_Z - 0.2] },
      { id: 'cn2', position: [-0.35, ty, -1.75], target: [-0.35, 1.65, CENTRAL_WALL.CENTER_Z - 0.2] },
      { id: 'cn3', position: [0.75, ty, -1.75], target: [0.75, 1.65, CENTRAL_WALL.CENTER_Z - 0.2] },

      // 东侧过道辅光轨道 (x = +3.10) -> 轻微向下洗亮窗畔木地板
      { id: 'e1', position: [3.1, ty, -2.2], target: [2.2, 0.4, -2.2] },
      { id: 'e2', position: [3.1, ty, 0.0], target: [2.2, 0.4, 0.0] },
      { id: 'e3', position: [3.1, ty, 2.2], target: [2.2, 0.4, 2.2] },
    ]

    return {
      upperSlabGeo: upperSlab,
      soffitNorthSouthGeo: soffitNS,
      soffitEastWestGeo: soffitEW,
      lipNorthSouthGeo: lipNS,
      lipEastWestGeo: lipEW,
      coveGlowNSGeo: coveGlowNS,
      coveGlowEWGeo: coveGlowEW,
      innerW: iW,
      innerL: iL,
      spotlights: list,
    }
  }, [])
  useOwnedResources(geos)
  const {
    upperSlabGeo,
    soffitNorthSouthGeo,
    soffitEastWestGeo,
    lipNorthSouthGeo,
    lipEastWestGeo,
    coveGlowNSGeo,
    coveGlowEWGeo,
    innerW,
    innerL,
    spotlights,
  } = geos

  const dropCenterY = (GALLERY.HEIGHT + CEILING.DROP_HEIGHT) / 2
  const lipCenterY = CEILING.DROP_HEIGHT + CEILING.COVE_LIP_HEIGHT / 2
  const coveStripY = CEILING.DROP_HEIGHT + 0.055
  const sw = CEILING.SOFFIT_WIDTH

  const plasterMatProps = {
    map: plasterTex.map,
    normalMap: plasterTex.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: plasterTex.roughnessMap,
    roughness: 0.95,
    aoMap: plasterTex.aoMap,
    aoMapIntensity: 0.38,
    color: '#fcf6ec',
    metalness: 0.0,
    envMapIntensity: 0.18,
  }

  return (
    <group name="ceiling-and-tracks" visible={visible}>
      {/* 1. 主顶板（回字形中央内凹高顶） */}
      <mesh
        geometry={upperSlabGeo}
        position={[0, GALLERY.HEIGHT + 0.09, 0]}
        receiveShadow
        castShadow
      >
        <meshStandardMaterial
          {...plasterMatProps}
          emissive={coveLightEnabled ? '#ffd9a8' : '#000000'}
          emissiveIntensity={
            coveLightEnabled ? (lightingMood === 'night' ? 0.22 : 0.12) : 0
          }
        />
      </mesh>

      {/* 2. 四周回字形下沉吊顶 */}
      {/* 北侧 */}
      <mesh
        geometry={soffitNorthSouthGeo}
        position={[0, dropCenterY, -GALLERY.HALF_L + sw / 2]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial {...plasterMatProps} />
      </mesh>
      {/* 南侧 */}
      <mesh
        geometry={soffitNorthSouthGeo}
        position={[0, dropCenterY, GALLERY.HALF_L - sw / 2]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial {...plasterMatProps} />
      </mesh>
      {/* 西侧 */}
      <mesh
        geometry={soffitEastWestGeo}
        position={[-GALLERY.HALF_W + sw / 2, dropCenterY, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial {...plasterMatProps} />
      </mesh>
      {/* 东侧（窗侧） */}
      <mesh
        geometry={soffitEastWestGeo}
        position={[GALLERY.HALF_W - sw / 2, dropCenterY, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial {...plasterMatProps} />
      </mesh>

      {/* 3. 回字形隐藏式灯槽遮光挡沿（外挑 14cm 形成藏灯暗槽） */}
      <group name="cove-fascia-lip">
        <mesh
          geometry={lipNorthSouthGeo}
          position={[0, lipCenterY, -(innerL / 2 - CEILING.COVE_POCKET_DEPTH)]}
          receiveShadow
        >
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
        <mesh
          geometry={lipNorthSouthGeo}
          position={[0, lipCenterY, innerL / 2 - CEILING.COVE_POCKET_DEPTH]}
          receiveShadow
        >
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
        <mesh
          geometry={lipEastWestGeo}
          position={[-(innerW / 2 - CEILING.COVE_POCKET_DEPTH), lipCenterY, 0]}
          receiveShadow
        >
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
        <mesh
          geometry={lipEastWestGeo}
          position={[innerW / 2 - CEILING.COVE_POCKET_DEPTH, lipCenterY, 0]}
          receiveShadow
        >
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>

        {/* 吊顶灯槽底部挑沿托板 */}
        <mesh position={[0, CEILING.DROP_HEIGHT + 0.012, -(innerL / 2 - CEILING.COVE_POCKET_DEPTH / 2)]}>
          <boxGeometry args={[innerW, 0.024, CEILING.COVE_POCKET_DEPTH]} />
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
        <mesh position={[0, CEILING.DROP_HEIGHT + 0.012, innerL / 2 - CEILING.COVE_POCKET_DEPTH / 2]}>
          <boxGeometry args={[innerW, 0.024, CEILING.COVE_POCKET_DEPTH]} />
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
        <mesh position={[-(innerW / 2 - CEILING.COVE_POCKET_DEPTH / 2), CEILING.DROP_HEIGHT + 0.012, 0]}>
          <boxGeometry args={[CEILING.COVE_POCKET_DEPTH, 0.024, innerL]} />
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
        <mesh position={[innerW / 2 - CEILING.COVE_POCKET_DEPTH / 2, CEILING.DROP_HEIGHT + 0.012, 0]}>
          <boxGeometry args={[CEILING.COVE_POCKET_DEPTH, 0.024, innerL]} />
          <meshStandardMaterial {...plasterMatProps} />
        </mesh>
      </group>

      {/* 4. 回字形隐藏式暖色暗藏 LED 灯带（2850K 柔和辉光） */}
      <group name="cove-led-strips">
        {[
          { geo: coveGlowNSGeo, pos: [0, coveStripY, -(innerL / 2 - 0.04)] as [number, number, number] },
          { geo: coveGlowNSGeo, pos: [0, coveStripY, innerL / 2 - 0.04] as [number, number, number] },
          { geo: coveGlowEWGeo, pos: [-(innerW / 2 - 0.04), coveStripY, 0] as [number, number, number] },
          { geo: coveGlowEWGeo, pos: [innerW / 2 - 0.04, coveStripY, 0] as [number, number, number] },
        ].map((strip, idx) => (
          <mesh key={idx} geometry={strip.geo} position={strip.pos}>
            <meshStandardMaterial
              color={coveLightEnabled ? '#fff0d4' : '#6b6359'}
              emissive={coveLightEnabled ? '#ffcb86' : '#000000'}
              emissiveIntensity={coveLightEnabled ? coveGlowIntensity : 0}
              toneMapped={false}
              roughness={0.35}
            />
          </mesh>
        ))}

        {/* 灯槽内壁暖色漫射晕光带（模拟真实灯槽向上洗墙衰减） */}
        {coveLightEnabled && (
          <>
            <mesh position={[0, CEILING.DROP_HEIGHT + 0.19, -(innerL / 2 + 0.002)]}>
              <planeGeometry args={[innerW, 0.24]} />
              <meshBasicMaterial color="#ffe0b2" transparent opacity={coveWashOpacity} depthWrite={false} />
            </mesh>
            <mesh
              position={[0, CEILING.DROP_HEIGHT + 0.19, innerL / 2 + 0.002]}
              rotation={[0, Math.PI, 0]}
            >
              <planeGeometry args={[innerW, 0.24]} />
              <meshBasicMaterial color="#ffe0b2" transparent opacity={coveWashOpacity} depthWrite={false} />
            </mesh>
            <mesh
              position={[-(innerW / 2 + 0.002), CEILING.DROP_HEIGHT + 0.19, 0]}
              rotation={[0, Math.PI / 2, 0]}
            >
              <planeGeometry args={[innerL, 0.24]} />
              <meshBasicMaterial color="#ffe0b2" transparent opacity={coveWashOpacity} depthWrite={false} />
            </mesh>
            <mesh
              position={[innerW / 2 + 0.002, CEILING.DROP_HEIGHT + 0.19, 0]}
              rotation={[0, -Math.PI / 2, 0]}
            >
              <planeGeometry args={[innerL, 0.24]} />
              <meshBasicMaterial color="#ffe0b2" transparent opacity={coveWashOpacity} depthWrite={false} />
            </mesh>
          </>
        )}
      </group>

      {/* 5. 哑光深古铜炭黑美术馆级射灯轨道系统 */}
      <TrackRailNetwork />

      {/* 6. 18 盏精细物理射灯灯头 */}
      <group name="physical-track-spotlights">
        {spotlights.map((spec) => (
          <SpotlightFixture key={spec.id} spec={spec} enabled={spotlightsEnabled} />
        ))}
      </group>
    </group>
  )
}

/**
 * 吊顶射灯金属轨道网络（含吊杆、槽型轨身与轨道端盖）
 */
function TrackRailNetwork() {
  const y = CEILING.TRACK_Y
  const railMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#2c2622',
        metalness: 0.72,
        roughness: 0.36,
      }),
    []
  )

  useOwnedResources(railMat)

  const rails: Array<{ pos: [number, number, number]; size: [number, number, number] }> = [
    // 环形主轨道（西、东、北、南）
    { pos: [-3.1, y, 0], size: [0.036, 0.032, 9.14] },
    { pos: [3.1, y, 0], size: [0.036, 0.032, 9.14] },
    { pos: [0, y, -4.55], size: [6.24, 0.032, 0.036] },
    { pos: [0, y, 4.55], size: [6.24, 0.032, 0.036] },
    // 中央双面展墙专用前后双轨
    { pos: [-0.35, y, 1.05], size: [3.4, 0.032, 0.036] },
    { pos: [-0.35, y, -1.75], size: [3.4, 0.032, 0.036] },
  ]

  // 细金属吊杆将轨道平滑连接至 4.20m 上顶板
  const hangers: Array<[number, number]> = [
    [-3.1, -4.55],
    [-3.1, 0],
    [-3.1, 4.55],
    [3.1, -4.55],
    [3.1, 0],
    [3.1, 4.55],
    [0, -4.55],
    [0, 4.55],
    [-1.7, 1.05],
    [1.0, 1.05],
    [-1.7, -1.75],
    [1.0, -1.75],
  ]

  const rodHeight = GALLERY.HEIGHT - y

  return (
    <group name="spotlight-track-rails">
      {rails.map((r, i) => (
        <mesh key={i} position={r.pos} material={railMat} castShadow>
          <boxGeometry args={r.size} />
        </mesh>
      ))}

      {hangers.map(([hx, hz], idx) => (
        <mesh key={idx} position={[hx, y + rodHeight / 2, hz]} material={railMat}>
          <cylinderGeometry args={[0.0055, 0.0055, rodHeight, 8]} />
        </mesh>
      ))}
    </group>
  )
}

/**
 * 单盏美术馆级物理射灯灯头：
 * 轨道电源盒 + 转向支架 + 散热肋条圆柱灯筒 + 防眩黑内杯 + 暖白发光光学透镜
 */
function SpotlightFixture({ spec, enabled }: { spec: SpotlightSpec; enabled: boolean }) {
  const { quaternion } = useMemo(() => {
    const pos = new THREE.Vector3(...spec.position)
    const tgt = new THREE.Vector3(...spec.target)
    const dir = tgt.clone().sub(pos).normalize()
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
    return { quaternion: quat }
  }, [spec.position, spec.target])

  return (
    <group position={spec.position}>
      {/* 轨道卡扣电源盒 */}
      <mesh position={[0, 0.032, 0]}>
        <boxGeometry args={[0.044, 0.028, 0.095]} />
        <meshStandardMaterial color="#27221e" metalness={0.68} roughness={0.38} />
      </mesh>

      {/* 转向吊臂 */}
      <mesh position={[0, -0.006, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.055, 10]} />
        <meshStandardMaterial color="#352e28" metalness={0.76} roughness={0.32} />
      </mesh>

      {/* 旋转灯头本体（指向目标展墙） */}
      <group position={[0, -0.042, 0]} quaternion={quaternion}>
        {/* 圆柱灯筒外壳 */}
        <mesh castShadow>
          <cylinderGeometry args={[0.036, 0.039, 0.145, 20]} />
          <meshStandardMaterial color="#2c2622" metalness={0.74} roughness={0.34} />
        </mesh>

        {/* 后部金属散热装饰环 */}
        <mesh position={[0, 0.058, 0]}>
          <cylinderGeometry args={[0.039, 0.039, 0.022, 20]} />
          <meshStandardMaterial color="#3c342d" metalness={0.8} roughness={0.28} />
        </mesh>

        {/* 前端哑光古铜微饰环 */}
        <mesh position={[0, -0.072, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.037, 0.0035, 10, 24]} />
          <meshStandardMaterial color="#7b6147" metalness={0.85} roughness={0.3} />
        </mesh>

        {/* 深黑防眩光内筒 */}
        <mesh position={[0, -0.056, 0]}>
          <cylinderGeometry args={[0.032, 0.032, 0.035, 18, 1, true]} />
          <meshStandardMaterial color="#11100f" roughness={0.95} side={THREE.BackSide} />
        </mesh>

        {/* 暖光光学透镜灯珠（开启时柔和触发 Bloom） */}
        <mesh position={[0, -0.064, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.026, 18]} />
          <meshStandardMaterial
            color={enabled ? '#fff5df' : '#3a352f'}
            emissive={enabled ? '#ffd89b' : '#000000'}
            emissiveIntensity={enabled ? 3.4 : 0}
            toneMapped={false}
            roughness={0.15}
          />
        </mesh>
      </group>
    </group>
  )
}

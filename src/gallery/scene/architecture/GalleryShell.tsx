import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { applyWorldBoxUVs, usePBRTextureSet } from '../../assets/textureLoader'
import { GALLERY, isWalkablePoint } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'
import { useExhibitStore } from '../../store/useExhibitStore'

/**
 * 拾光记忆馆 · 建筑外围主壳体
 * 包含：
 * - 人字拼暖色橡木地板（世界米制 UV + 微妙清漆清面层 + 点击地面自动漫步交互）
 * - 左侧、北侧（主展墙）、南侧（入口门洞墙）奶油色微水泥/灰泥厚墙体
 * - 四周 12cm 高倒角暖色橡木踢脚线 + 建筑级暗影留缝
 * - 南侧极简内凹橡木入口门与哑光黄铜拉手（360° 环视完整无破绽）
 */
export function GalleryShell() {
  const floorTex = usePBRTextureSet('floor')
  const plasterTex = usePBRTextureSet('plaster')
  const woodTex = usePBRTextureSet('wood')

  const cameraMode = useGalleryStore((s) => s.cameraMode)
  const requestWalkTo = useGalleryStore((s) => s.requestWalkTo)
  const setHoverFloor = useGalleryStore((s) => s.setHoverFloor)
  const setCameraMode = useGalleryStore((s) => s.setCameraMode)

  const pointerDownPos = useRef<{ x: number; y: number } | null>(null)
  const lastClickTime = useRef(0)

  // 世界米制几何体集合（确保贴图在任何尺寸下都无拉伸）
  const geos = useMemo(() => {
    const W = GALLERY.WIDTH
    const L = GALLERY.LENGTH
    const H = GALLERY.HEIGHT
    const T = GALLERY.WALL_THICKNESS
    const SH = GALLERY.SKIRTING_HEIGHT
    const SD = GALLERY.SKIRTING_DEPTH

    const box = (w: number, h: number, d: number) =>
      applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d))

    // 地板略大于室内净尺寸，伸入墙底避免漏光缝隙
    const floor = box(W + T * 2, 0.16, L + T * 2)

    // 左侧整面展墙 (-X)
    const leftWall = box(T, H, L + T * 2)
    // 北侧主展墙 (-Z)
    const backWall = box(W, H, T)

    // 南侧入口墙 (+Z)：保留 1.48m × 2.66m 内凹木门洞（门洞中心 x = -1.65）
    const doorCenterX = -1.65
    const doorW = 1.48
    const doorH = 2.66
    const doorLeftEdge = doorCenterX - doorW / 2 // -2.39
    const doorRightEdge = doorCenterX + doorW / 2 // -0.91

    const frontLeftW = doorLeftEdge - -GALLERY.HALF_W // 2.11
    const frontRightW = GALLERY.HALF_W - doorRightEdge // 5.41
    const frontHeaderH = H - doorH // 1.54

    const frontWallLeft = box(frontLeftW, H, T)
    const frontWallRight = box(frontRightW, H, T)
    const frontWallHeader = box(doorW, frontHeaderH, T)
    const doorBackPanel = box(doorW + 0.12, doorH + 0.06, 0.12)

    // 12cm 倒角踢脚线截面（使用 Extrude 做出真实 45° 上沿倒角）
    const makeSkirtingGeo = (length: number) => {
      const shape = new THREE.Shape()
      const chamfer = 0.0055
      shape.moveTo(0, 0)
      shape.lineTo(SD, 0)
      shape.lineTo(SD, SH - chamfer)
      shape.lineTo(SD - chamfer, SH)
      shape.lineTo(0, SH)
      shape.closePath()
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: length,
        bevelEnabled: false,
        steps: 1,
      })
      return applyWorldBoxUVs(geo)
    }

    const skirtLeft = makeSkirtingGeo(L)
    const skirtBack = makeSkirtingGeo(W)
    const skirtFrontLeft = makeSkirtingGeo(frontLeftW - 0.04)
    const skirtFrontRight = makeSkirtingGeo(frontRightW - 0.04)

    // 踢脚线顶部 6mm 建筑暗影留缝条
    const shadowGapLeft = new THREE.BoxGeometry(0.006, 0.007, L)
    const shadowGapBack = new THREE.BoxGeometry(W, 0.007, 0.006)
    const shadowGapFrontLeft = new THREE.BoxGeometry(frontLeftW - 0.04, 0.007, 0.006)
    const shadowGapFrontRight = new THREE.BoxGeometry(frontRightW - 0.04, 0.007, 0.006)

    // 入口门扇与门套
    const doorLeaf = box(doorW - 0.08, doorH - 0.04, 0.06)
    const doorJambSide = box(0.045, doorH, 0.36)
    const doorJambTop = box(doorW + 0.04, 0.045, 0.36)

    return {
      floor,
      leftWall,
      backWall,
      frontWallLeft,
      frontWallRight,
      frontWallHeader,
      doorBackPanel,
      skirtLeft,
      skirtBack,
      skirtFrontLeft,
      skirtFrontRight,
      shadowGapLeft,
      shadowGapBack,
      shadowGapFrontLeft,
      shadowGapFrontRight,
      doorLeaf,
      doorJambSide,
      doorJambTop,
      doorMeta: {
        doorCenterX,
        doorW,
        doorH,
        doorLeftEdge,
        doorRightEdge,
        frontLeftW,
        frontRightW,
        frontHeaderH,
      },
    }
  }, [])
  useOwnedResources(geos)

  // 地板点击漫步逻辑（精确区分拖拽与点击）
  const handleFloorPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    pointerDownPos.current = { x: e.clientX, y: e.clientY }
  }

  const handleFloorPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const p = e.point
    const valid = isWalkablePoint(p.x, p.z)
    setHoverFloor([p.x, 0.003, p.z], valid)
  }

  const handleFloorPointerOut = () => {
    setHoverFloor(null, false)
  }

  const handleFloorPointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || !pointerDownPos.current) return
    const dx = e.clientX - pointerDownPos.current.x
    const dy = e.clientY - pointerDownPos.current.y
    pointerDownPos.current = null
    if (Math.hypot(dx, dy) > 6) return // 正在拖拽环顾，不触发步行

    const exhibitState = useExhibitStore.getState()
    if (exhibitState.curateMode === 'dragging') return
    if (exhibitState.selectedId) {
      exhibitState.selectExhibit(null)
    }

    const p = e.point
    if (!isWalkablePoint(p.x, p.z)) return

    const now = performance.now()
    const isDoubleClick = now - lastClickTime.current < 340
    lastClickTime.current = now

    if (cameraMode === 'walkthrough') {
      requestWalkTo([p.x, 0, p.z])
    } else if (isDoubleClick) {
      // 俯瞰模式下双击地面，丝滑降落到该点进入漫游视角
      setCameraMode('walkthrough')
      requestWalkTo([p.x, 0, p.z])
    }
  }

  const { doorMeta } = geos
  const T = GALLERY.WALL_THICKNESS
  const H = GALLERY.HEIGHT

  return (
    <group name="gallery-shell">
      {/* 1. 人字拼暖色橡木地板（带细腻清漆光泽与 2K PBR 通道） */}
      <mesh
        name="herringbone-oak-floor"
        geometry={geos.floor}
        position={[0, -0.08, 0]}
        receiveShadow
        onPointerDown={handleFloorPointerDown}
        onPointerMove={handleFloorPointerMove}
        onPointerOut={handleFloorPointerOut}
        onPointerUp={handleFloorPointerUp}
      >
        <meshPhysicalMaterial
          map={floorTex.map}
          normalMap={floorTex.normalMap}
          normalScale={new THREE.Vector2(0.58, 0.58)}
          roughnessMap={floorTex.roughnessMap}
          roughness={0.78}
          aoMap={floorTex.aoMap}
          aoMapIntensity={0.62}
          color="#f4e6d2"
          metalness={0.0}
          clearcoat={0.18}
          clearcoatRoughness={0.34}
          envMapIntensity={0.78}
        />
      </mesh>

      {/* 2. 左侧奶油色微水泥主展墙 (-X) */}
      <mesh
        name="left-exhibition-wall"
        geometry={geos.leftWall}
        position={[-GALLERY.HALF_W - T / 2, H / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={plasterTex.map}
          normalMap={plasterTex.normalMap}
          normalScale={new THREE.Vector2(0.42, 0.42)}
          roughnessMap={plasterTex.roughnessMap}
          roughness={0.93}
          aoMap={plasterTex.aoMap}
          aoMapIntensity={0.55}
          color="#f6efe4"
          metalness={0.0}
          envMapIntensity={0.48}
        />
      </mesh>

      {/* 3. 北侧（远端）主视觉奶油色微水泥展墙 (-Z) */}
      <mesh
        name="north-hero-wall"
        geometry={geos.backWall}
        position={[0, H / 2, -GALLERY.HALF_L - T / 2]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={plasterTex.map}
          normalMap={plasterTex.normalMap}
          normalScale={new THREE.Vector2(0.42, 0.42)}
          roughnessMap={plasterTex.roughnessMap}
          roughness={0.93}
          aoMap={plasterTex.aoMap}
          aoMapIntensity={0.55}
          color="#f6efe4"
          metalness={0.0}
          envMapIntensity={0.48}
        />
      </mesh>

      {/* 4. 南侧（入口端）微水泥墙面（含内凹木门洞） */}
      <group name="south-entrance-wall">
        <mesh
          geometry={geos.frontWallLeft}
          position={[-GALLERY.HALF_W + doorMeta.frontLeftW / 2, H / 2, GALLERY.HALF_L + T / 2]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={plasterTex.map}
            normalMap={plasterTex.normalMap}
            normalScale={new THREE.Vector2(0.42, 0.42)}
            roughnessMap={plasterTex.roughnessMap}
            roughness={0.93}
            aoMap={plasterTex.aoMap}
            aoMapIntensity={0.55}
            color="#f6efe4"
            envMapIntensity={0.48}
          />
        </mesh>

        <mesh
          geometry={geos.frontWallRight}
          position={[doorMeta.doorRightEdge + doorMeta.frontRightW / 2, H / 2, GALLERY.HALF_L + T / 2]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={plasterTex.map}
            normalMap={plasterTex.normalMap}
            normalScale={new THREE.Vector2(0.42, 0.42)}
            roughnessMap={plasterTex.roughnessMap}
            roughness={0.93}
            aoMap={plasterTex.aoMap}
            aoMapIntensity={0.55}
            color="#f6efe4"
            envMapIntensity={0.48}
          />
        </mesh>

        <mesh
          geometry={geos.frontWallHeader}
          position={[
            doorMeta.doorCenterX,
            doorMeta.doorH + doorMeta.frontHeaderH / 2,
            GALLERY.HALF_L + T / 2,
          ]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={plasterTex.map}
            normalMap={plasterTex.normalMap}
            normalScale={new THREE.Vector2(0.42, 0.42)}
            roughnessMap={plasterTex.roughnessMap}
            roughness={0.93}
            aoMap={plasterTex.aoMap}
            aoMapIntensity={0.55}
            color="#f6efe4"
            envMapIntensity={0.48}
          />
        </mesh>

        {/* 门洞背后封闭遮光板 */}
        <mesh
          geometry={geos.doorBackPanel}
          position={[doorMeta.doorCenterX, doorMeta.doorH / 2, GALLERY.HALF_L + T + 0.04]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#3c2f24" roughness={0.9} />
        </mesh>

        {/* 极简内凹实木门套与暖色橡木入口门 */}
        <group name="entrance-oak-door">
          {/* 左门套 */}
          <mesh
            geometry={geos.doorJambSide}
            position={[doorMeta.doorLeftEdge + 0.0225, doorMeta.doorH / 2, GALLERY.HALF_L + 0.18]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              map={woodTex.map}
              normalMap={woodTex.normalMap}
              normalScale={new THREE.Vector2(0.45, 0.45)}
              roughnessMap={woodTex.roughnessMap}
              roughness={0.68}
              aoMap={woodTex.aoMap}
              color="#d8be9e"
              envMapIntensity={0.65}
            />
          </mesh>
          {/* 右门套 */}
          <mesh
            geometry={geos.doorJambSide}
            position={[doorMeta.doorRightEdge - 0.0225, doorMeta.doorH / 2, GALLERY.HALF_L + 0.18]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              map={woodTex.map}
              normalMap={woodTex.normalMap}
              normalScale={new THREE.Vector2(0.45, 0.45)}
              roughnessMap={woodTex.roughnessMap}
              roughness={0.68}
              aoMap={woodTex.aoMap}
              color="#d8be9e"
              envMapIntensity={0.65}
            />
          </mesh>
          {/* 上门套 */}
          <mesh
            geometry={geos.doorJambTop}
            position={[doorMeta.doorCenterX, doorMeta.doorH - 0.0225, GALLERY.HALF_L + 0.18]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              map={woodTex.map}
              normalMap={woodTex.normalMap}
              normalScale={new THREE.Vector2(0.45, 0.45)}
              roughnessMap={woodTex.roughnessMap}
              roughness={0.68}
              aoMap={woodTex.aoMap}
              color="#d8be9e"
              envMapIntensity={0.65}
            />
          </mesh>
          {/* 橡木主门扇 */}
          <mesh
            geometry={geos.doorLeaf}
            position={[doorMeta.doorCenterX, (doorMeta.doorH - 0.04) / 2, GALLERY.HALF_L + 0.28]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              map={woodTex.map}
              normalMap={woodTex.normalMap}
              normalScale={new THREE.Vector2(0.5, 0.5)}
              roughnessMap={woodTex.roughnessMap}
              roughness={0.62}
              aoMap={woodTex.aoMap}
              color="#caa982"
              envMapIntensity={0.7}
            />
          </mesh>
          {/* 极简拉丝哑光黄铜长条门把手 */}
          <group position={[doorMeta.doorRightEdge - 0.19, 1.15, GALLERY.HALF_L + 0.22]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.011, 0.011, 0.56, 16]} />
              <meshStandardMaterial color="#c9a56b" metalness={0.88} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.2, 0.032]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.065, 12]} />
              <meshStandardMaterial color="#c9a56b" metalness={0.88} roughness={0.28} />
            </mesh>
            <mesh position={[0, -0.2, 0.032]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.065, 12]} />
              <meshStandardMaterial color="#c9a56b" metalness={0.88} roughness={0.28} />
            </mesh>
          </group>
        </group>
      </group>

      {/* 5. 12cm 高暖色橡木倒角踢脚线 + 建筑级暗影留缝 */}
      <group name="perimeter-oak-skirting">
        {/* 左墙踢脚线 (-X) */}
        <mesh
          geometry={geos.skirtLeft}
          position={[-GALLERY.HALF_W, 0, -GALLERY.HALF_L]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={woodTex.map}
            normalMap={woodTex.normalMap}
            normalScale={new THREE.Vector2(0.45, 0.45)}
            roughnessMap={woodTex.roughnessMap}
            roughness={0.64}
            aoMap={woodTex.aoMap}
            color="#d8be9b"
            envMapIntensity={0.68}
          />
        </mesh>
        <mesh
          geometry={geos.shadowGapLeft}
          position={[-GALLERY.HALF_W + 0.003, GALLERY.SKIRTING_HEIGHT + 0.0035, 0]}
        >
          <meshStandardMaterial color="#2a221c" roughness={0.95} />
        </mesh>

        {/* 北墙踢脚线 (-Z) */}
        <mesh
          geometry={geos.skirtBack}
          position={[-GALLERY.HALF_W, 0, -GALLERY.HALF_L]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={woodTex.map}
            normalMap={woodTex.normalMap}
            normalScale={new THREE.Vector2(0.45, 0.45)}
            roughnessMap={woodTex.roughnessMap}
            roughness={0.64}
            aoMap={woodTex.aoMap}
            color="#d8be9b"
            envMapIntensity={0.68}
          />
        </mesh>
        <mesh
          geometry={geos.shadowGapBack}
          position={[0, GALLERY.SKIRTING_HEIGHT + 0.0035, -GALLERY.HALF_L + 0.003]}
        >
          <meshStandardMaterial color="#2a221c" roughness={0.95} />
        </mesh>

        {/* 南墙左侧踢脚线 (+Z) */}
        <mesh
          geometry={geos.skirtFrontLeft}
          position={[doorMeta.doorLeftEdge - 0.04, 0, GALLERY.HALF_L]}
          rotation={[0, -Math.PI / 2, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={woodTex.map}
            normalMap={woodTex.normalMap}
            normalScale={new THREE.Vector2(0.45, 0.45)}
            roughnessMap={woodTex.roughnessMap}
            roughness={0.64}
            aoMap={woodTex.aoMap}
            color="#d8be9b"
            envMapIntensity={0.68}
          />
        </mesh>
        <mesh
          geometry={geos.shadowGapFrontLeft}
          position={[
            -GALLERY.HALF_W + (doorMeta.frontLeftW - 0.04) / 2,
            GALLERY.SKIRTING_HEIGHT + 0.0035,
            GALLERY.HALF_L - 0.003,
          ]}
        >
          <meshStandardMaterial color="#2a221c" roughness={0.95} />
        </mesh>

        {/* 南墙右侧踢脚线 (+Z) */}
        <mesh
          geometry={geos.skirtFrontRight}
          position={[GALLERY.HALF_W, 0, GALLERY.HALF_L]}
          rotation={[0, -Math.PI / 2, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={woodTex.map}
            normalMap={woodTex.normalMap}
            normalScale={new THREE.Vector2(0.45, 0.45)}
            roughnessMap={woodTex.roughnessMap}
            roughness={0.64}
            aoMap={woodTex.aoMap}
            color="#d8be9b"
            envMapIntensity={0.68}
          />
        </mesh>
        <mesh
          geometry={geos.shadowGapFrontRight}
          position={[
            doorMeta.doorRightEdge + 0.04 + (doorMeta.frontRightW - 0.04) / 2,
            GALLERY.SKIRTING_HEIGHT + 0.0035,
            GALLERY.HALF_L - 0.003,
          ]}
        >
          <meshStandardMaterial color="#2a221c" roughness={0.95} />
        </mesh>
      </group>
    </group>
  )
}

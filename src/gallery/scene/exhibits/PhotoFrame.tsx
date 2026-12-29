import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { useExhibitTexture, usePBRTextureSet } from '../../assets/textureLoader'
import { computeFrameDimensions, type ExhibitItem } from '../../exhibits/types'
import { getWallQuaternion } from '../../exhibits/wallSurfaces'
import {
  createBeveledMatBoardGeometry,
  createOuterFrameMoldingGeometry,
} from './frameGeometry'
import { MuseumPlaque } from './MuseumPlaque'
import { useExhibitStore } from '../../store/useExhibitStore'

interface PhotoFrameProps {
  exhibit: ExhibitItem
}

/**
 * 微距级 5 层物理真实相框组件（PhotoFrame）
 * 1. 背板与 1.5cm 真实挂件缝隙（产生真实背面软投影与 N8AO 接触阴影）
 * 2. 45° 斜接拼角倒角外框（支持 原木橡木 / 深色胡桃木 / 极简哑光黑 / 拉丝香槟金 4 种 PBR 材质）
 * 3. 内部凹陷 8-Ply 白色厚卡纸（Mat Board，4.8mm 真实厚度 + 45° 纯棉斜切内窗倒角）
 * 4. 哑光收藏级相纸照片层（保留原图真实长宽比，≤1024px 纹理防爆显存）
 * 5. 最外层极薄防眩光博物馆玻璃（MeshPhysicalMaterial，柔和环境反光不遮清晰度）
 * + 右下角极简微型美术馆展品铭牌（标题 + 日期 + 地点）
 */
export function PhotoFrame({ exhibit }: PhotoFrameProps) {
  const woodTex = usePBRTextureSet('wood')
  const plasterTex = usePBRTextureSet('plaster')

  const selectedId = useExhibitStore((s) => s.selectedId)
  const draggingExhibitId = useExhibitStore((s) => s.draggingExhibitId)
  const curateMode = useExhibitStore((s) => s.curateMode)
  const selectExhibit = useExhibitStore((s) => s.selectExhibit)
  const startDraggingExhibit = useExhibitStore((s) => s.startDraggingExhibit)

  const isSelected = selectedId === exhibit.id
  const isBeingDragged = draggingExhibitId === exhibit.id
  const [hovered, setHovered] = useState(false)

  const pointerDownInfo = useRef<{ x: number; y: number; time: number } | null>(null)

  const dims = useMemo(
    () => computeFrameDimensions(exhibit.sizePreset, exhibit.aspectRatio, exhibit.scale),
    [exhibit.sizePreset, exhibit.aspectRatio, exhibit.scale]
  )

  const quaternion = useMemo(() => getWallQuaternion(exhibit.normal), [exhibit.normal])

  const photoTexture = useExhibitTexture(exhibit.imageUrl)

  // 构建 5 层精密几何体
  const geos = useMemo(() => {
    const { outerW, outerH, matW, matH, matMargin, moldingW, moldingD, standoffGap } = dims

    // Layer 2: 45° 斜接倒角外框
    const outerFrame = createOuterFrameMoldingGeometry(
      outerW,
      outerH,
      moldingW,
      moldingD,
      standoffGap
    )

    // Layer 3: 4.8mm 凹陷厚卡纸 + 45° 斜切棉纸内沿
    const zMatBack = standoffGap + 0.0085
    const { faceGeo: matFace, bevelCoreGeo: matBevel } = createBeveledMatBoardGeometry(
      matW,
      matH,
      matMargin,
      zMatBack
    )

    return { outerFrame, matFace, matBevel, zMatBack }
  }, [dims])

  const selectionEdgesGeo = useMemo(() => {
    const plane = new THREE.PlaneGeometry(dims.outerW + 0.024, dims.outerH + 0.024)
    const edges = new THREE.EdgesGeometry(plane)
    plane.dispose()
    return edges
  }, [dims.outerW, dims.outerH])

  useOwnedResources(geos)
  useOwnedResources(selectionEdgesGeo)

  // 4 种博物馆级 PBR 外框材质配置
  const frameMaterial = useMemo(() => {
    const style = exhibit.frameStyle
    if (style === 'oak') {
      return (
        <meshPhysicalMaterial
          map={woodTex.map}
          normalMap={woodTex.normalMap}
          normalScale={new THREE.Vector2(0.52, 0.52)}
          roughnessMap={woodTex.roughnessMap}
          roughness={0.58}
          aoMap={woodTex.aoMap}
          aoMapIntensity={0.55}
          color="#dec29a"
          metalness={0.0}
          clearcoat={0.14}
          clearcoatRoughness={0.42}
          envMapIntensity={0.75}
        />
      )
    }
    if (style === 'walnut') {
      return (
        <meshPhysicalMaterial
          map={woodTex.map}
          normalMap={woodTex.normalMap}
          normalScale={new THREE.Vector2(0.55, 0.55)}
          roughnessMap={woodTex.roughnessMap}
          roughness={0.46}
          aoMap={woodTex.aoMap}
          aoMapIntensity={0.62}
          color="#5c3e2b"
          metalness={0.0}
          clearcoat={0.26}
          clearcoatRoughness={0.28}
          envMapIntensity={0.85}
        />
      )
    }
    if (style === 'matte-black') {
      return (
        <meshPhysicalMaterial
          normalMap={woodTex.normalMap}
          normalScale={new THREE.Vector2(0.14, 0.14)}
          roughness={0.54}
          color="#1e1d1c"
          metalness={0.24}
          clearcoat={0.08}
          clearcoatRoughness={0.52}
          envMapIntensity={0.65}
        />
      )
    }
    // champagne-gold: 拉丝香槟金金属阳极氧化
    return (
      <meshPhysicalMaterial
        normalMap={woodTex.normalMap}
        normalScale={new THREE.Vector2(0.16, 0.04)}
        roughness={0.27}
        color="#d7b67b"
        metalness={0.88}
        clearcoat={0.22}
        clearcoatRoughness={0.22}
        envMapIntensity={1.2}
      />
    )
  }, [exhibit.frameStyle, woodTex])

  // 交互：点击选中画作；选中状态下直接按住拖动即可在墙面微调位置
  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (curateMode === 'placing' || e.button !== 0) return
    e.stopPropagation()
    pointerDownInfo.current = { x: e.clientX, y: e.clientY, time: performance.now() }
  }

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!pointerDownInfo.current || curateMode !== 'idle') return
    if (!isSelected) return
    const dist = Math.hypot(
      e.clientX - pointerDownInfo.current.x,
      e.clientY - pointerDownInfo.current.y
    )
    if (dist > 8) {
      pointerDownInfo.current = null
      e.stopPropagation()
      startDraggingExhibit(exhibit.id)
    }
  }

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (curateMode === 'placing' || e.button !== 0 || !pointerDownInfo.current) return
    e.stopPropagation()
    const dist = Math.hypot(
      e.clientX - pointerDownInfo.current.x,
      e.clientY - pointerDownInfo.current.y
    )
    pointerDownInfo.current = null
    if (dist <= 6) {
      selectExhibit(exhibit.id)
    }
  }

  const { outerW, outerH, matW, matH, photoW, photoH, moldingD, standoffGap } = dims
  const zBackboard = standoffGap + 0.003
  const zPhoto = geos.zMatBack - 0.0008
  const zGlass = standoffGap + moldingD - 0.0085

  // 铭牌位于画框右下角外侧墙面，下沿与画框底边协调对齐
  const plaquePos: [number, number, number] = [
    outerW / 2 + 0.125,
    -outerH / 2 + 0.045,
    0,
  ]

  // 正在墙面上拖动该画作时，原实心本体先半隐，由 PlacementOverlay3D 实时渲染带激光标尺的拖动预览
  if (isBeingDragged) return null

  return (
    <group
      name={`photo-frame-${exhibit.id}`}
      position={exhibit.position}
      quaternion={quaternion}
      onPointerOver={(e) => {
        if (curateMode === 'placing') return
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = isSelected ? 'grab' : 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        if (curateMode === 'idle') document.body.style.cursor = 'auto'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* Layer 1A: 内缩隐藏式 1.5cm 挂件龙骨垫条（产生真实背面投影与 1.5cm 墙面悬浮阴影缝） */}
      <mesh position={[0, 0, standoffGap / 2]} castShadow receiveShadow>
        <boxGeometry
          args={[
            Math.max(0.12, outerW - 0.11),
            Math.max(0.12, outerH - 0.11),
            standoffGap,
          ]}
        />
        <meshStandardMaterial color="#241e19" roughness={0.95} metalness={0.0} />
      </mesh>

      {/* Layer 1B: 收藏级无酸背板（位于 1.5cm 缝隙之外，阻光防漏） */}
      <mesh position={[0, 0, zBackboard]} castShadow receiveShadow>
        <boxGeometry args={[outerW - 0.012, outerH - 0.012, 0.006]} />
        <meshStandardMaterial color="#3c342c" roughness={0.92} metalness={0.0} />
      </mesh>

      {/* Layer 2: 45° 斜接拼角倒角外框（4 种真实 PBR 材质） */}
      <mesh geometry={geos.outerFrame} castShadow receiveShadow>
        {frameMaterial}
      </mesh>

      {/* Layer 3A: 4.8mm 厚白色无酸棉质卡纸（Mat Board 主体） */}
      <mesh geometry={geos.matFace} castShadow receiveShadow>
        <meshStandardMaterial
          normalMap={plasterTex.normalMap}
          normalScale={new THREE.Vector2(0.08, 0.08)}
          color="#f6f1e8"
          roughness={0.94}
          metalness={0.0}
          envMapIntensity={0.26}
        />
      </mesh>

      {/* Layer 3B: 卡纸内窗口 45° 纯棉亮白切口斜边（捕捉顶灯微高光并衬托景深） */}
      <mesh geometry={geos.matBevel} receiveShadow>
        <meshStandardMaterial
          color="#fdfaf4"
          roughness={0.92}
          metalness={0.0}
          envMapIntensity={0.32}
        />
      </mesh>

      {/* Layer 4: 哑光美术馆相纸照片层（严格保持原图真实长宽比，微哑光质感不反塑料光） */}
      <mesh position={[0, 0, zPhoto]} receiveShadow>
        <planeGeometry args={[photoW + 0.008, photoH + 0.008]} />
        {photoTexture ? (
          <meshStandardMaterial
            key={`photo-tex-${exhibit.imageUrl}`}
            map={photoTexture}
            color="#ffffff"
            roughness={0.72}
            metalness={0.0}
            envMapIntensity={0.18}
          />
        ) : (
          <meshStandardMaterial
            key="photo-placeholder"
            color="#d8cec0"
            roughness={0.85}
          />
        )}
      </mesh>

      {/* Layer 5: 最外层极薄博物馆级防眩光玻璃（MeshPhysicalMaterial 柔和环境反光） */}
      <mesh position={[0, 0, zGlass]}>
        <planeGeometry args={[matW + 0.006, matH + 0.006]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.085}
          roughness={0.06}
          metalness={0.04}
          clearcoat={0.9}
          clearcoatRoughness={0.08}
          reflectivity={0.68}
          envMapIntensity={0.92}
          depthWrite={false}
        />
      </mesh>

      {/* 选中或悬停时的极细香槟金轮廓微光反馈 */}
      {(isSelected || (hovered && curateMode === 'idle')) && (
        <lineSegments
          geometry={selectionEdgesGeo}
          position={[0, 0, standoffGap + moldingD + 0.003]}
        >
          <lineBasicMaterial
            color={isSelected ? '#f2c882' : '#e8d5b8'}
            transparent
            opacity={isSelected ? 0.92 : 0.48}
          />
        </lineSegments>
      )}

      {/* 右下角墙面极简微型美术馆展品铭牌 */}
      <MuseumPlaque
        title={exhibit.title}
        date={exhibit.date}
        location={exhibit.location}
        position={plaquePos}
      />
    </group>
  )
}

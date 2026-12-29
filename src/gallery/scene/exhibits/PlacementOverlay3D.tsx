import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { useExhibitTexture } from '../../assets/textureLoader'
import {
  HANGABLE_WALL_LIST,
  WALL_SURFACES,
  computeSnappedWallPlacement,
  getWallQuaternion,
  worldToWallUV,
  type SnappedPlacementResult,
} from '../../exhibits/wallSurfaces'
import { computeFrameDimensions, FRAME_STYLES, type HangableWallId } from '../../exhibits/types'
import { useExhibitStore } from '../../store/useExhibitStore'

/**
 * 任意位置自由布展 Raycaster 交互层 + 美术馆激光水平仪辅助对齐系统
 * - 挂新画模式（placing）：鼠标滑过任意可挂画墙面（含中央双面隔断墙正反面），实时吸附预览，单击确认挂画
 * - 墙面拖动模式（dragging）：直接拖动已有画作在墙面甚至跨墙面丝滑微调，松手或单击落位
 * - 智能激光水平仪：自动吸附邻画中线/顶沿/底沿、155cm 美术馆标准视平线、墙面中轴线与 30cm 标准画距
 */
export function PlacementOverlay3D() {
  const curateMode = useExhibitStore((s) => s.curateMode)
  const placementDraft = useExhibitStore((s) => s.placementDraft)
  const draggingExhibitId = useExhibitStore((s) => s.draggingExhibitId)
  const exhibits = useExhibitStore((s) => s.exhibits)
  const commitPlacement = useExhibitStore((s) => s.commitPlacement)
  const finishDraggingExhibit = useExhibitStore((s) => s.finishDraggingExhibit)
  const cancelCurateMode = useExhibitStore((s) => s.cancelCurateMode)

  const [snapState, setSnapState] = useState<SnappedPlacementResult | null>(null)
  const pointerDownScreen = useRef<{ x: number; y: number } | null>(null)

  const activeDraggingExhibit = useMemo(
    () => (draggingExhibitId ? exhibits.find((e) => e.id === draggingExhibitId) ?? null : null),
    [draggingExhibitId, exhibits]
  )

  // 当前正在预览/拖动的尺寸与视觉参数
  const activePreviewSpec = useMemo(() => {
    if (curateMode === 'placing' && placementDraft) {
      return {
        imageUrl: placementDraft.previewUrl,
        frameStyle: placementDraft.frameStyle,
        dims: computeFrameDimensions(
          placementDraft.sizePreset,
          placementDraft.aspectRatio,
          placementDraft.scale
        ),
        excludeId: null as string | null,
      }
    }
    if (curateMode === 'dragging' && activeDraggingExhibit) {
      return {
        imageUrl: activeDraggingExhibit.imageUrl,
        frameStyle: activeDraggingExhibit.frameStyle,
        dims: computeFrameDimensions(
          activeDraggingExhibit.sizePreset,
          activeDraggingExhibit.aspectRatio,
          activeDraggingExhibit.scale
        ),
        excludeId: activeDraggingExhibit.id,
      }
    }
    return null
  }, [curateMode, placementDraft, activeDraggingExhibit])

  const previewTex = useExhibitTexture(activePreviewSpec?.imageUrl)

  // 当进入拖动模式时，初始化预览位置为该画作当前所在位置
  useEffect(() => {
    if (curateMode === 'dragging' && activeDraggingExhibit) {
      setSnapState({
        wallId: activeDraggingExhibit.wallId,
        wallU: activeDraggingExhibit.wallU,
        wallY: activeDraggingExhibit.wallY,
        position: activeDraggingExhibit.position,
        normal: activeDraggingExhibit.normal,
        guides: [],
        snapTags: [],
        nearestNeighborGapCm: null,
      })
    } else if (curateMode === 'idle') {
      setSnapState(null)
    }
  }, [curateMode, activeDraggingExhibit])

  // ESC 退出挂画或拖动模式；拖动模式松开鼠标全局落位
  useEffect(() => {
    if (curateMode === 'idle') return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelCurateMode()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [curateMode, cancelCurateMode])

  // 拖动模式下，松开鼠标左键即完成落位
  const snapStateRef = useRef(snapState)
  snapStateRef.current = snapState

  useEffect(() => {
    if (curateMode !== 'dragging' || !draggingExhibitId) return

    const onWindowPointerUp = () => {
      const latest = snapStateRef.current
      if (latest) {
        void finishDraggingExhibit({
          id: draggingExhibitId,
          wallId: latest.wallId,
          wallU: latest.wallU,
          wallY: latest.wallY,
          position: latest.position,
          normal: latest.normal,
        })
      } else {
        cancelCurateMode()
      }
    }

    window.addEventListener('pointerup', onWindowPointerUp)
    return () => window.removeEventListener('pointerup', onWindowPointerUp)
  }, [curateMode, draggingExhibitId, finishDraggingExhibit, cancelCurateMode])

  if (curateMode === 'idle' || !activePreviewSpec) return null

  const { dims, frameStyle, excludeId } = activePreviewSpec

  const handleWallPointerMove = (wallId: HangableWallId, e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const { wallU: rawU, wallY: rawY } = worldToWallUV(wallId, e.point)

    const sameWallNeighbors = exhibits
      .filter((ex) => ex.wallId === wallId && ex.id !== excludeId)
      .map((ex) => {
        const d = computeFrameDimensions(ex.sizePreset, ex.aspectRatio, ex.scale)
        return {
          id: ex.id,
          wallU: ex.wallU,
          wallY: ex.wallY,
          outerW: d.outerW,
          outerH: d.outerH,
        }
      })

    const snapped = computeSnappedWallPlacement({
      wallId,
      rawU,
      rawY,
      outerW: dims.outerW,
      outerH: dims.outerH,
      neighbors: sameWallNeighbors,
    })
    setSnapState(snapped)
  }

  const handleWallPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    pointerDownScreen.current = { x: e.clientX, y: e.clientY }
  }

  const handleWallPointerUp = (wallId: HangableWallId, e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || curateMode !== 'placing' || !pointerDownScreen.current) return
    const dist = Math.hypot(
      e.clientX - pointerDownScreen.current.x,
      e.clientY - pointerDownScreen.current.y
    )
    pointerDownScreen.current = null
    if (dist > 7) return // 用户正在拖拽旋转视角，不触发挂画

    e.stopPropagation()
    const { wallU: rawU, wallY: rawY } = worldToWallUV(wallId, e.point)
    const sameWallNeighbors = exhibits
      .filter((ex) => ex.wallId === wallId)
      .map((ex) => {
        const d = computeFrameDimensions(ex.sizePreset, ex.aspectRatio, ex.scale)
        return {
          id: ex.id,
          wallU: ex.wallU,
          wallY: ex.wallY,
          outerW: d.outerW,
          outerH: d.outerH,
        }
      })

    const finalSnap = computeSnappedWallPlacement({
      wallId,
      rawU,
      rawY,
      outerW: dims.outerW,
      outerH: dims.outerH,
      neighbors: sameWallNeighbors,
    })

    void commitPlacement({
      wallId: finalSnap.wallId,
      wallU: finalSnap.wallU,
      wallY: finalSnap.wallY,
      position: finalSnap.position,
      normal: finalSnap.normal,
    })
  }

  const previewQuat = snapState ? getWallQuaternion(snapState.normal) : null
  const frameSwatch = FRAME_STYLES[frameStyle].swatch

  return (
    <group name="curate-placement-overlay">
      {/* 1. 5 面精准隐形可挂画墙面 Raycaster 吸附靶面（FrontSide 保证隔墙穿透准确命中可见正面） */}
      {HANGABLE_WALL_LIST.map((wall) => {
        const w = wall.uBounds[1] - wall.uBounds[0]
        const h = wall.yBounds[1] - wall.yBounds[0]
        const midU = (wall.uBounds[0] + wall.uBounds[1]) / 2
        const midY = (wall.yBounds[0] + wall.yBounds[1]) / 2
        const center = wall.origin
          .clone()
          .addScaledVector(wall.rightAxis, midU)
          .add(new THREE.Vector3(0, midY, 0))
          .addScaledVector(wall.normal, 0.004)
        const quat = getWallQuaternion([wall.normal.x, wall.normal.y, wall.normal.z])

        return (
          <mesh
            key={wall.id}
            position={center}
            quaternion={quat}
            onPointerMove={(e) => handleWallPointerMove(wall.id, e)}
            onPointerDown={handleWallPointerDown}
            onPointerUp={(e) => handleWallPointerUp(wall.id, e)}
          >
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial
              color="#ffe5b8"
              transparent
              opacity={0.04}
              depthWrite={false}
              side={THREE.FrontSide}
            />
          </mesh>
        )
      })}

      {/* 2. 美术馆激光水平仪辅助对齐线（Figma 风格暖金色细激光线） */}
      {snapState?.guides.map((guide) => (
        <Line
          key={guide.id}
          points={[guide.start, guide.end]}
          color="#f6c76d"
          lineWidth={1.8}
          dashed
          dashSize={0.08}
          gapSize={0.05}
          transparent
          opacity={0.95}
        />
      ))}

      {/* 3. 半透明实时预览框 + 尺寸标尺与激光吸附状态浮标 */}
      {snapState && previewQuat && (
        <group position={snapState.position} quaternion={previewQuat}>
          {/* 半透明外框投影框体 */}
          <mesh position={[0, 0, dims.standoffGap + dims.moldingD / 2]}>
            <boxGeometry args={[dims.outerW, dims.outerH, dims.moldingD]} />
            <meshStandardMaterial
              color={frameSwatch}
              transparent
              opacity={0.48}
              roughness={0.5}
              depthWrite={false}
            />
          </mesh>

          {/* 半透明白卡纸预览层 */}
          <mesh position={[0, 0, dims.standoffGap + dims.moldingD - 0.008]}>
            <planeGeometry args={[dims.matW, dims.matH]} />
            <meshBasicMaterial
              color="#faf5eb"
              transparent
              opacity={0.72}
              depthWrite={false}
            />
          </mesh>

          {/* 半透明原图预览层 */}
          <mesh position={[0, 0, dims.standoffGap + dims.moldingD - 0.005]}>
            <planeGeometry args={[dims.photoW, dims.photoH]} />
            {previewTex ? (
              <meshBasicMaterial
                key={`preview-tex-${activePreviewSpec.imageUrl}`}
                map={previewTex}
                transparent
                opacity={0.9}
                depthWrite={false}
              />
            ) : (
              <meshBasicMaterial
                key="preview-placeholder"
                color="#e8d8be"
                transparent
                opacity={0.65}
                depthWrite={false}
              />
            )}
          </mesh>

          {/* 发光香槟金激光边框线 */}
          <Line
            points={[
              [-dims.outerW / 2, -dims.outerH / 2, dims.standoffGap + dims.moldingD + 0.004],
              [dims.outerW / 2, -dims.outerH / 2, dims.standoffGap + dims.moldingD + 0.004],
              [dims.outerW / 2, dims.outerH / 2, dims.standoffGap + dims.moldingD + 0.004],
              [-dims.outerW / 2, dims.outerH / 2, dims.standoffGap + dims.moldingD + 0.004],
              [-dims.outerW / 2, -dims.outerH / 2, dims.standoffGap + dims.moldingD + 0.004],
            ]}
            color="#ffd27d"
            lineWidth={2.2}
          />

          {/* 上方水平宽度标尺线 */}
          <Line
            points={[
              [-dims.outerW / 2, dims.outerH / 2 + 0.06, 0.02],
              [dims.outerW / 2, dims.outerH / 2 + 0.06, 0.02],
            ]}
            color="#ffe3a8"
            lineWidth={1.4}
          />
          {/* 右侧竖直高度标尺线 */}
          <Line
            points={[
              [dims.outerW / 2 + 0.06, -dims.outerH / 2, 0.02],
              [dims.outerW / 2 + 0.06, dims.outerH / 2, 0.02],
            ]}
            color="#ffe3a8"
            lineWidth={1.4}
          />

          {/* 精准尺寸标尺与激光吸附状态浮标 */}
          <Html
            position={[0, dims.outerH / 2 + 0.17, 0.04]}
            center
            zIndexRange={[30, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <div className="whitespace-nowrap rounded-xl border border-[#f2c882]/45 bg-[#1d1712]/88 px-3 py-1.5 text-center shadow-xl backdrop-blur-md">
              <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-[#faf3e6]">
                <span className="text-[#f2c882]">{WALL_SURFACES[snapState.wallId].label}</span>
                <span className="text-[#f2c882]/40">|</span>
                <span className="font-mono">
                  {Math.round(dims.outerW * 100)} × {Math.round(dims.outerH * 100)} cm
                </span>
                <span className="text-[#f2c882]/40">·</span>
                <span className="font-mono text-[#e5d2b5]">
                  距地 {Math.round(snapState.wallY * 100)}cm
                </span>
              </div>

              {(snapState.snapTags.length > 0 || snapState.nearestNeighborGapCm !== null) && (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                  {snapState.snapTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[#e9b872]/25 px-2 py-0.5 text-[10px] tracking-wide text-[#ffdfa8]"
                    >
                      ✦ {tag}
                    </span>
                  ))}
                  {snapState.nearestNeighborGapCm !== null && (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-[#e8d9c2]">
                      邻画距 {snapState.nearestNeighborGapCm}cm
                    </span>
                  )}
                </div>
              )}
            </div>
          </Html>
        </group>
      )}
    </group>
  )
}

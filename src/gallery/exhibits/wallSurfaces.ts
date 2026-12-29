import * as THREE from 'three'
import { CENTRAL_WALL, GALLERY } from '../scene/constants'
import { computeFrameDimensions, type ExhibitMetadata, type HangableWallId } from './types'

export interface WallSurfaceSpec {
  id: HangableWallId
  label: string
  /** 墙面中心原点（落在墙体表面上，Y = 0 地面标高） */
  origin: THREE.Vector3
  /** 指向室内空间的单位外法线（对应相框局部 +Z） */
  normal: THREE.Vector3
  /** 面向该墙面时观者右手方向单位向量（Up × Normal，对应相框局部 +X） */
  rightAxis: THREE.Vector3
  /** 水平可挂画边界 [minU, maxU]（米，相对于 origin） */
  uBounds: [number, number]
  /** 竖直可挂画边界 [minY, maxY]（米，距地面高度） */
  yBounds: [number, number]
}

const UP = new THREE.Vector3(0, 1, 0)

function defineWall(
  id: HangableWallId,
  label: string,
  origin: [number, number, number],
  normal: [number, number, number],
  uBounds: [number, number],
  yBounds: [number, number]
): WallSurfaceSpec {
  const n = new THREE.Vector3(...normal).normalize()
  const right = new THREE.Vector3().crossVectors(UP, n).normalize()
  return {
    id,
    label,
    origin: new THREE.Vector3(...origin),
    normal: n,
    rightAxis: right,
    uBounds,
    yBounds,
  }
}

/**
 * 拾光记忆馆 · 5 面可自由挂画墙体精准数学定义
 * 包含：中央双面隔断墙正/反面、北侧主展墙、左侧长展墙、南侧入口右侧墙面
 */
export const WALL_SURFACES: Record<HangableWallId, WallSurfaceSpec> = {
  'central-south': defineWall(
    'central-south',
    '中央展墙 · 正面',
    [CENTRAL_WALL.CENTER_X, 0, CENTRAL_WALL.CENTER_Z + CENTRAL_WALL.DEPTH / 2],
    [0, 0, 1],
    // 避开左右端头 14cm 圆角区，确保画框背板完整贴合平整墙面
    [-(CENTRAL_WALL.WIDTH / 2 - 0.18), CENTRAL_WALL.WIDTH / 2 - 0.18],
    [0.38, CENTRAL_WALL.HEIGHT - 0.18]
  ),
  'central-north': defineWall(
    'central-north',
    '中央展墙 · 背面',
    [CENTRAL_WALL.CENTER_X, 0, CENTRAL_WALL.CENTER_Z - CENTRAL_WALL.DEPTH / 2],
    [0, 0, -1],
    [-(CENTRAL_WALL.WIDTH / 2 - 0.18), CENTRAL_WALL.WIDTH / 2 - 0.18],
    [0.38, CENTRAL_WALL.HEIGHT - 0.18]
  ),
  north: defineWall(
    'north',
    '北侧主展墙',
    [0, 0, -GALLERY.HALF_L],
    [0, 0, 1],
    [-(GALLERY.HALF_W - 0.18), GALLERY.HALF_W - 0.18],
    [0.38, 3.62]
  ),
  west: defineWall(
    'west',
    '左侧长展墙',
    [-GALLERY.HALF_W, 0, 0],
    [1, 0, 0],
    [-(GALLERY.HALF_L - 0.18), GALLERY.HALF_L - 0.18],
    [0.38, 3.62]
  ),
  'south-right': defineWall(
    'south-right',
    '南侧入口右展墙',
    [1.82, 0, GALLERY.HALF_L],
    [0, 0, -1],
    [-2.5, 2.5],
    [0.38, 3.62]
  ),
}

export const HANGABLE_WALL_LIST: WallSurfaceSpec[] = Object.values(WALL_SURFACES)

/** 标准美术馆策展中心视平线高度：1.55m */
export const MUSEUM_EYE_LINE_Y = 1.55

/** 批量布展优先使用齐眼高的一排，再向上下扩展。预留方形画幅和铭牌空间，
 * 后续将横版换为竖版也不会挤占相邻批量展品。 */
export function findAutoPlacement(exhibits: ExhibitMetadata[]) {
  const occupied = exhibits.map((item) => ({
    ...item,
    ...computeFrameDimensions(item.sizePreset, item.aspectRatio, item.scale),
  }))
  const { outerW: width, outerH: height } = computeFrameDimensions('small', 1)
  const step = width + 0.3
  for (const offset of [0, 0.82, -0.82, 1.64]) {
    const wallY = MUSEUM_EYE_LINE_Y + offset
    for (const wall of HANGABLE_WALL_LIST) {
      if (wallY < wall.yBounds[0] + height / 2 || wallY > wall.yBounds[1] - height / 2) continue
      // 从两端向内排，首批照片可直接挂在入口示范作品的两侧。
      const minU = wall.uBounds[0] + width / 2 + 0.12
      const maxU = wall.uBounds[1] - width / 2 - 0.22
      const columns = Math.floor((maxU - minU) / step) + 1
      for (let i = 0; i < columns; i++) {
        const wallU = columns === 1 ? (minU + maxU) / 2 : minU + (maxU - minU) * i / (columns - 1)
        const overlaps = occupied.some((ex) =>
          ex.wallId === wall.id &&
          Math.abs(ex.wallU - wallU) < (width + ex.outerW) / 2 + 0.24 &&
          Math.abs(ex.wallY - wallY) < (height + ex.outerH) / 2 + 0.09
        )
        if (!overlaps) {
          return {
            wallId: wall.id,
            wallU,
            wallY,
            position: wallUVToWorld(wall.id, wallU, wallY),
            normal: wall.normal.toArray() as [number, number, number],
          }
        }
      }
    }
  }
  return null
}

/**
 * 将墙面局部坐标 (wallU, wallY) 转换为 3D 世界坐标
 */
export function wallUVToWorld(
  wallId: HangableWallId,
  wallU: number,
  wallY: number
): [number, number, number] {
  const spec = WALL_SURFACES[wallId]
  const p = spec.origin
    .clone()
    .addScaledVector(spec.rightAxis, wallU)
    .addScaledVector(UP, wallY)
  return [p.x, p.y, p.z]
}

/**
 * 将 3D 世界击中点投影回某面墙的局部坐标 (wallU, wallY)
 */
export function worldToWallUV(
  wallId: HangableWallId,
  worldPoint: THREE.Vector3
): { wallU: number; wallY: number } {
  const spec = WALL_SURFACES[wallId]
  const rel = worldPoint.clone().sub(spec.origin)
  return {
    wallU: rel.dot(spec.rightAxis),
    wallY: worldPoint.y,
  }
}

/**
 * 根据墙面外法线计算相框的精准世界旋转四元数（局部 +X = 观者右侧, +Y = 上, +Z = 墙面外法线）
 */
export function getWallQuaternion(normal: [number, number, number]): THREE.Quaternion {
  const n = new THREE.Vector3(...normal).normalize()
  const right = new THREE.Vector3().crossVectors(UP, n).normalize()
  const m = new THREE.Matrix4().makeBasis(right, UP, n)
  return new THREE.Quaternion().setFromRotationMatrix(m)
}

export interface SnapGuideLine {
  id: string
  orientation: 'horizontal' | 'vertical'
  label: string
  start: [number, number, number]
  end: [number, number, number]
}

export interface SnappedPlacementResult {
  wallId: HangableWallId
  wallU: number
  wallY: number
  position: [number, number, number]
  normal: [number, number, number]
  guides: SnapGuideLine[]
  snapTags: string[]
  nearestNeighborGapCm: number | null
}

/**
 * Figma / 美术馆激光水平仪智能吸附算法
 * 自动检测：
 * 1. 相邻画作的中心线 / 顶沿 / 底沿水平齐平
 * 2. 美术馆标准视平线 (155cm)
 * 3. 墙面垂直中轴线 / 相邻画作纵向中线
 * 4. 30cm 美术馆标准黄金画距吸附
 */
export function computeSnappedWallPlacement(params: {
  wallId: HangableWallId
  rawU: number
  rawY: number
  outerW: number
  outerH: number
  neighbors: Array<{
    id: string
    wallU: number
    wallY: number
    outerW: number
    outerH: number
  }>
}): SnappedPlacementResult {
  const { wallId, rawU, rawY, outerW, outerH, neighbors } = params
  const spec = WALL_SURFACES[wallId]

  // 右侧为 15.6cm 极简展品铭牌预留完整安全边距，杜绝铭牌探出中央圆角展墙边缘
  const plaqueExtraRight = 0.215
  const minU = spec.uBounds[0] + outerW / 2 + 0.04
  const maxU = spec.uBounds[1] - outerW / 2 - plaqueExtraRight
  const minY = spec.yBounds[0] + outerH / 2
  const maxY = spec.yBounds[1] - outerH / 2

  let wallU = THREE.MathUtils.clamp(rawU, Math.min(minU, maxU), Math.max(minU, maxU))
  let wallY = THREE.MathUtils.clamp(rawY, Math.min(minY, maxY), Math.max(minY, maxY))

  const snapThresholdY = 0.075
  const snapThresholdU = 0.08
  const guides: SnapGuideLine[] = []
  const snapTags: string[] = []

  // --- A. 水平激光对齐（Y 轴） ---
  let bestYDelta = snapThresholdY
  let snappedYVal: number | null = null
  let snappedYLineY: number | null = null
  let snappedYLabel = ''

  // 1) 优先吸附同墙面已有画作（中线、顶沿、底沿）
  for (const nb of neighbors) {
    const nbTop = nb.wallY + nb.outerH / 2
    const nbBottom = nb.wallY - nb.outerH / 2

    const candidates = [
      { targetY: nb.wallY, lineY: nb.wallY, label: '邻画中线齐平' },
      { targetY: nbTop - outerH / 2, lineY: nbTop, label: '邻画上沿齐平' },
      { targetY: nbBottom + outerH / 2, lineY: nbBottom, label: '邻画下沿齐平' },
    ]
    for (const c of candidates) {
      const d = Math.abs(wallY - c.targetY)
      if (d < bestYDelta && c.targetY >= minY && c.targetY <= maxY) {
        bestYDelta = d
        snappedYVal = c.targetY
        snappedYLineY = c.lineY
        snappedYLabel = c.label
      }
    }
  }

  // 2) 若未吸附邻画，检测美术馆 155cm 标准视平线
  if (snappedYVal === null) {
    const dEye = Math.abs(wallY - MUSEUM_EYE_LINE_Y)
    if (dEye < snapThresholdY && MUSEUM_EYE_LINE_Y >= minY && MUSEUM_EYE_LINE_Y <= maxY) {
      snappedYVal = MUSEUM_EYE_LINE_Y
      snappedYLineY = MUSEUM_EYE_LINE_Y
      snappedYLabel = '标准视平线 155cm'
    }
  }

  if (snappedYVal !== null && snappedYLineY !== null) {
    wallY = snappedYVal
    snapTags.push(snappedYLabel)
    const offset = spec.normal.clone().multiplyScalar(0.012)
    const startVec = new THREE.Vector3(...wallUVToWorld(wallId, spec.uBounds[0], snappedYLineY)).add(offset)
    const endVec = new THREE.Vector3(...wallUVToWorld(wallId, spec.uBounds[1], snappedYLineY)).add(offset)
    guides.push({
      id: `h-${snappedYLabel}`,
      orientation: 'horizontal',
      label: snappedYLabel,
      start: [startVec.x, startVec.y, startVec.z],
      end: [endVec.x, endVec.y, endVec.z],
    })
  }

  // --- B. 垂直激光对齐（U 轴） ---
  let bestUDelta = snapThresholdU
  let snappedUVal: number | null = null
  let snappedULineU: number | null = null
  let snappedULabel = ''

  // 1) 墙面居中轴线
  if (Math.abs(wallU) < bestUDelta && 0 >= minU && 0 <= maxU) {
    bestUDelta = Math.abs(wallU)
    snappedUVal = 0
    snappedULineU = 0
    snappedULabel = '墙面居中轴线'
  }

  // 2) 邻画纵向中线或 30cm 标准画距留白
  const idealGap = 0.3
  for (const nb of neighbors) {
    const dCenter = Math.abs(wallU - nb.wallU)
    if (dCenter < bestUDelta && nb.wallU >= minU && nb.wallU <= maxU) {
      bestUDelta = dCenter
      snappedUVal = nb.wallU
      snappedULineU = nb.wallU
      snappedULabel = '邻画纵向对齐'
    }

    const rightTargetU = nb.wallU + nb.outerW / 2 + idealGap + outerW / 2
    const leftTargetU = nb.wallU - nb.outerW / 2 - idealGap - outerW / 2

    if (Math.abs(wallU - rightTargetU) < bestUDelta && rightTargetU >= minU && rightTargetU <= maxU) {
      bestUDelta = Math.abs(wallU - rightTargetU)
      snappedUVal = rightTargetU
      snappedULineU = nb.wallU + nb.outerW / 2 + idealGap / 2
      snappedULabel = '标准画距 30cm'
    }
    if (Math.abs(wallU - leftTargetU) < bestUDelta && leftTargetU >= minU && leftTargetU <= maxU) {
      bestUDelta = Math.abs(wallU - leftTargetU)
      snappedUVal = leftTargetU
      snappedULineU = nb.wallU - nb.outerW / 2 - idealGap / 2
      snappedULabel = '标准画距 30cm'
    }
  }

  if (snappedUVal !== null && snappedULineU !== null) {
    wallU = snappedUVal
    snapTags.push(snappedULabel)
    const offset = spec.normal.clone().multiplyScalar(0.012)
    const startVec = new THREE.Vector3(...wallUVToWorld(wallId, snappedULineU, spec.yBounds[0])).add(offset)
    const endVec = new THREE.Vector3(...wallUVToWorld(wallId, snappedULineU, spec.yBounds[1])).add(offset)
    guides.push({
      id: `v-${snappedULabel}`,
      orientation: 'vertical',
      label: snappedULabel,
      start: [startVec.x, startVec.y, startVec.z],
      end: [endVec.x, endVec.y, endVec.z],
    })
  }

  // 计算到最近邻画的边缘间距（厘米）
  let nearestNeighborGapCm: number | null = null
  for (const nb of neighbors) {
    const gap = Math.abs(wallU - nb.wallU) - (outerW / 2 + nb.outerW / 2)
    if (gap >= -0.02) {
      const cm = Math.max(0, Math.round(gap * 100))
      if (nearestNeighborGapCm === null || cm < nearestNeighborGapCm) {
        nearestNeighborGapCm = cm
      }
    }
  }

  return {
    wallId,
    wallU,
    wallY,
    position: wallUVToWorld(wallId, wallU, wallY),
    normal: [spec.normal.x, spec.normal.y, spec.normal.z],
    guides,
    snapTags,
    nearestNeighborGapCm,
  }
}

/**
 * 计算走近细赏某幅画作时的理想第一人称观展相机位置与注视点
 */
export function computeInspectCameraPose(exhibit: Pick<ExhibitMetadata, 'position' | 'normal' | 'sizePreset' | 'scale'>): {
  camPos: [number, number, number]
  target: [number, number, number]
} {
  const pos = new THREE.Vector3(...exhibit.position)
  const norm = new THREE.Vector3(...exhibit.normal).normalize()
  const right = new THREE.Vector3().crossVectors(UP, norm).normalize()

  const baseDist =
    exhibit.sizePreset === 'small'
      ? 1.48
      : exhibit.sizePreset === 'medium'
        ? 1.98
        : exhibit.sizePreset === 'large'
          ? 2.48
          : 2.95
  const dist = baseDist * Math.min(Math.max(exhibit.scale, 0.78), 1.35)

  // 向观者右侧优雅偏移构图，使画框与右下角展品铭牌完整居中呈现在左侧主视野，不被右侧明信片/抽屉遮挡
  const drawerOffset = dist * 0.24
  const shiftedTarget = pos.clone().addScaledVector(right, drawerOffset)
  const cam = shiftedTarget.clone().addScaledVector(norm, dist)
  cam.y = THREE.MathUtils.clamp(pos.y, 1.34, 1.82)
  cam.x = THREE.MathUtils.clamp(cam.x, -GALLERY.HALF_W + 0.65, GALLERY.HALF_W - 0.65)
  cam.z = THREE.MathUtils.clamp(cam.z, -GALLERY.HALF_L + 0.65, GALLERY.HALF_L - 0.65)

  return {
    camPos: [cam.x, cam.y, cam.z],
    target: [shiftedTarget.x, shiftedTarget.y, shiftedTarget.z],
  }
}

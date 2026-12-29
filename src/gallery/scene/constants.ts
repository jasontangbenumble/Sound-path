import * as THREE from 'three'

/**
 * 拾光记忆馆 · 真实米制空间尺度常量 (单位: 米 m)
 * 空间净尺寸：长 12.0m (Z) × 宽 9.0m (X) × 高 4.2m (Y)
 */
export const GALLERY = {
  WIDTH: 9.0, // X: -4.5 .. +4.5
  LENGTH: 12.0, // Z: -6.0 .. +6.0
  HEIGHT: 4.2, // Y:  0.0 .. +4.2
  HALF_W: 4.5,
  HALF_L: 6.0,
  WALL_THICKNESS: 0.44, // 建筑厚墙体，形成真实内凹窗台与门洞进深
  SKIRTING_HEIGHT: 0.12, // 12cm 木质踢脚线
  SKIRTING_DEPTH: 0.018,
  EYE_HEIGHT: 1.62, // 标准画廊观展视平线高度
} as const

/**
 * 中央双面展墙参数（带圆角与倒角）
 */
export const CENTRAL_WALL = {
  CENTER_X: -0.35,
  CENTER_Z: -0.35,
  WIDTH: 3.8, // X 向宽度
  DEPTH: 0.38, // Z 向厚度
  HEIGHT: 3.12, // 顶面净高（留出上方通透空间）
  CORNER_RADIUS: 0.14, // 端头圆角半径
  BEVEL_SIZE: 0.016, // 顶部与端面柔和倒角
} as const

/**
 * 右侧整面 3 联落地拱形木格栅窗参数 (位于 +X 墙面)
 */
export const ARCH_WINDOWS = {
  BAY_CENTERS_Z: [-3.45, 0.0, 3.45] as const,
  WIDTH: 2.36, // 单窗净宽
  HALF_WIDTH: 1.18,
  SILL_HEIGHT: 0.24, // 低矮内凹木质窗台高度
  SPRING_HEIGHT: 2.62, // 拱形起拱线高度
  ARCH_RADIUS: 1.18, // 半圆拱半径（拱顶 = 2.62 + 1.18 = 3.80m）
  FRAME_OFFSET_X: 0.26, // 窗框在 44cm 墙体内凹进深位置
} as const

/**
 * 顶部隐藏式回字形吊顶灯槽参数
 */
export const CEILING = {
  DROP_HEIGHT: 3.88, // 回字形外圈吊顶底面标高
  SOFFIT_WIDTH: 1.12, // 四周吊顶挑宽
  COVE_LIP_HEIGHT: 0.09, // 灯槽遮光挡板高度
  COVE_POCKET_DEPTH: 0.14, // 灯槽内凹进深
  TRACK_Y: 3.85, // 射灯轨道安装高度
} as const

/**
 * 午后暖阳方向矢量与基准参数
 * 阳光从右侧 (+X) 拱形落地窗斜射入室，向 (-X, -Y, -Z) 投出清晰的木格栅与拱形光影
 */
export const SUN_CONFIG = {
  BASE_AZIMUTH_DEG: 18, // 略微偏前 (+Z)，斜向洒入室内深处
  BASE_ELEVATION_DEG: 27, // 午后三四点黄金低仰角
  DISTANCE: 22,
  TARGET: new THREE.Vector3(-0.4, 0.35, -0.5),
} as const

/**
 * 根据仰角与方位角计算午后太阳世界坐标
 */
export function computeSunPosition(elevationDeg: number, azimuthDeg: number): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(elevationDeg)
  const az = THREE.MathUtils.degToRad(azimuthDeg)
  const horiz = Math.cos(el) * SUN_CONFIG.DISTANCE
  const x = Math.cos(az) * horiz
  const z = Math.sin(az) * horiz
  const y = Math.sin(el) * SUN_CONFIG.DISTANCE
  return new THREE.Vector3(x, y, z)
}

/**
 * 预设观展机位
 */
export interface GalleryViewpoint {
  id: string
  label: string
  subtitle: string
  position: [number, number, number]
  target: [number, number, number]
  mode: 'walkthrough' | 'overview'
}

export const VIEWPOINTS: Record<string, GalleryViewpoint> = {
  entrance: {
    id: 'entrance',
    label: '主入口全景',
    subtitle: '拾光初见 · 午后斜阳',
    position: [-1.15, GALLERY.EYE_HEIGHT, 5.15],
    target: [0.65, 1.56, -0.85],
    mode: 'walkthrough',
  },
  windowLight: {
    id: 'windowLight',
    label: '拱窗光影',
    subtitle: '亚麻轻纱 · 格栅暖阳',
    position: [0.35, GALLERY.EYE_HEIGHT, 2.55],
    target: [4.45, 1.62, -0.35],
    mode: 'walkthrough',
  },
  centralWall: {
    id: 'centralWall',
    label: '中央展墙',
    subtitle: '微水泥肌理 · 圆角导光',
    position: [1.65, 1.56, 2.45],
    target: [-0.45, 1.48, -0.35],
    mode: 'walkthrough',
  },
  northGallery: {
    id: 'northGallery',
    label: '北侧静谧区',
    subtitle: '双面展墙背面 · 纵深构图',
    position: [-2.25, GALLERY.EYE_HEIGHT, -4.45],
    target: [1.55, 1.52, 0.25],
    mode: 'walkthrough',
  },
  overview: {
    id: 'overview',
    label: '俯瞰布展',
    subtitle: '上帝视角 · 空间统筹',
    position: [-7.4, 10.8, 8.2],
    target: [0.0, 0.55, -0.15],
    mode: 'overview',
  },
}

/**
 * 检测某个地面 (x, z) 是否在合法可行走区域内（避开四周墙面与中央展墙）
 */
export function isWalkablePoint(x: number, z: number): boolean {
  const wallMargin = 0.62
  if (
    x < -GALLERY.HALF_W + wallMargin ||
    x > GALLERY.HALF_W - wallMargin ||
    z < -GALLERY.HALF_L + wallMargin ||
    z > GALLERY.HALF_L - wallMargin
  ) {
    return false
  }

  // 中央双面展墙碰撞包围盒（带人体舒适安全余量）
  const pad = 0.52
  const minX = CENTRAL_WALL.CENTER_X - CENTRAL_WALL.WIDTH / 2 - pad
  const maxX = CENTRAL_WALL.CENTER_X + CENTRAL_WALL.WIDTH / 2 + pad
  const minZ = CENTRAL_WALL.CENTER_Z - CENTRAL_WALL.DEPTH / 2 - pad
  const maxZ = CENTRAL_WALL.CENTER_Z + CENTRAL_WALL.DEPTH / 2 + pad

  if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
    return false
  }

  return true
}

/**
 * 将漫游点约束在可行走边界内（用于键盘漫步或边缘点击修正）
 */
export function clampToWalkable(x: number, z: number): [number, number] {
  const wallMargin = 0.65
  let cx = THREE.MathUtils.clamp(x, -GALLERY.HALF_W + wallMargin, GALLERY.HALF_W - wallMargin)
  let cz = THREE.MathUtils.clamp(z, -GALLERY.HALF_L + wallMargin, GALLERY.HALF_L - wallMargin)

  const pad = 0.54
  const minX = CENTRAL_WALL.CENTER_X - CENTRAL_WALL.WIDTH / 2 - pad
  const maxX = CENTRAL_WALL.CENTER_X + CENTRAL_WALL.WIDTH / 2 + pad
  const minZ = CENTRAL_WALL.CENTER_Z - CENTRAL_WALL.DEPTH / 2 - pad
  const maxZ = CENTRAL_WALL.CENTER_Z + CENTRAL_WALL.DEPTH / 2 + pad

  if (cx > minX && cx < maxX && cz > minZ && cz < maxZ) {
    const dLeft = Math.abs(cx - minX)
    const dRight = Math.abs(maxX - cx)
    const dBack = Math.abs(cz - minZ)
    const dFront = Math.abs(maxZ - cz)
    const minD = Math.min(dLeft, dRight, dBack, dFront)
    if (minD === dLeft) cx = minX
    else if (minD === dRight) cx = maxX
    else if (minD === dBack) cz = minZ
    else cz = maxZ
  }

  return [cx, cz]
}

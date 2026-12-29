export type FrameStyle = 'oak' | 'walnut' | 'matte-black' | 'champagne-gold'

export type FrameSizePreset = 'small' | 'medium' | 'large' | 'panorama'

export type HangableWallId =
  | 'central-south'
  | 'central-north'
  | 'north'
  | 'west'
  | 'south-right'

export interface FrameStyleMeta {
  id: FrameStyle
  label: string
  enLabel: string
  swatch: string
  accent: string
}

export const FRAME_STYLES: Record<FrameStyle, FrameStyleMeta> = {
  oak: {
    id: 'oak',
    label: '原木橡木',
    enLabel: 'Natural Oak',
    swatch: '#c8a477',
    accent: '#e2c59c',
  },
  walnut: {
    id: 'walnut',
    label: '深色胡桃木',
    enLabel: 'American Walnut',
    swatch: '#573a27',
    accent: '#7a543b',
  },
  'matte-black': {
    id: 'matte-black',
    label: '极简哑光黑',
    enLabel: 'Matte Black',
    swatch: '#222120',
    accent: '#44413e',
  },
  'champagne-gold': {
    id: 'champagne-gold',
    label: '拉丝香槟金',
    enLabel: 'Champagne Gold',
    swatch: '#c9aa71',
    accent: '#e8cfa0',
  },
}

export interface FrameSizeMeta {
  id: FrameSizePreset
  label: string
  subtitle: string
  /** 照片画芯最长边基准米制长度 */
  baseLongEdge: number
  /** 卡纸单侧留白宽度（米） */
  matMargin: number
  /** 外框正面边框宽度（米） */
  moldingWidth: number
  /** 外框总厚度（米） */
  moldingDepth: number
}

export const FRAME_SIZE_PRESETS: Record<FrameSizePreset, FrameSizeMeta> = {
  small: {
    id: 'small',
    label: '小幅',
    subtitle: '精选小品 · 约 55cm',
    baseLongEdge: 0.42,
    matMargin: 0.052,
    moldingWidth: 0.025,
    moldingDepth: 0.032,
  },
  medium: {
    id: 'medium',
    label: '中幅',
    subtitle: '标准策展 · 约 90cm',
    baseLongEdge: 0.72,
    matMargin: 0.068,
    moldingWidth: 0.031,
    moldingDepth: 0.036,
  },
  large: {
    id: 'large',
    label: '大幅',
    subtitle: '主墙焦段 · 约 135cm',
    baseLongEdge: 1.12,
    matMargin: 0.084,
    moldingWidth: 0.037,
    moldingDepth: 0.04,
  },
  panorama: {
    id: 'panorama',
    label: '全景',
    subtitle: '宽幅长卷 · 约 185cm',
    baseLongEdge: 1.62,
    matMargin: 0.078,
    moldingWidth: 0.036,
    moldingDepth: 0.04,
  },
}

export interface FrameDimensions {
  photoW: number
  photoH: number
  matMargin: number
  matW: number
  matH: number
  moldingW: number
  moldingD: number
  outerW: number
  outerH: number
  /** 背板与墙面的真实挂件投影缝隙：严格 1.5cm */
  standoffGap: number
}

/**
 * 根据尺寸档位、原图真实长宽比与缩放倍率，计算相框 5 层结构的真实米制几何尺寸
 */
export function computeFrameDimensions(
  sizePreset: FrameSizePreset,
  aspectRatio: number,
  scale = 1.0
): FrameDimensions {
  const preset = FRAME_SIZE_PRESETS[sizePreset]
  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 4 / 3
  const clampedScale = Math.min(Math.max(scale || 1.0, 0.6), 1.55)

  let photoW: number
  let photoH: number
  const longEdge = preset.baseLongEdge * clampedScale

  if (safeAspect >= 1) {
    photoW = longEdge
    photoH = longEdge / safeAspect
    // 全景档若遇方图，适当约束高度防止顶天立地
    const maxH = sizePreset === 'panorama' ? 1.18 * clampedScale : 1.55
    if (photoH > maxH) {
      photoH = maxH
      photoW = photoH * safeAspect
    }
  } else {
    photoH = Math.min(longEdge, 1.48 * clampedScale)
    photoW = photoH * safeAspect
  }

  const matMargin = preset.matMargin * Math.pow(clampedScale, 0.55)
  const moldingW = preset.moldingWidth * Math.pow(clampedScale, 0.4)
  const moldingD = preset.moldingDepth

  const matW = photoW + matMargin * 2
  const matH = photoH + matMargin * 2
  const outerW = matW + moldingW * 2
  const outerH = matH + moldingW * 2

  return {
    photoW,
    photoH,
    matMargin,
    matW,
    matH,
    moldingW,
    moldingD,
    outerW,
    outerH,
    standoffGap: 0.015, // 1.5cm 真实挂件缝隙
  }
}

export interface ExhibitMetadata {
  id: string
  /** 旧版记录无此字段，读库时兼容已被替换照片的示范画框。 */
  photoSource?: 'sample' | 'user'
  title: string
  date: string
  location: string
  story: string
  frameStyle: FrameStyle
  sizePreset: FrameSizePreset
  scale: number
  aspectRatio: number
  naturalWidth: number
  naturalHeight: number
  wallId: HangableWallId
  wallU: number
  wallY: number
  position: [number, number, number]
  normal: [number, number, number]
  /** 可选：绑定到该画作的语音或音乐片段文件名（音频本体存放在 IndexedDB audioBlobs） */
  audioName?: string
  createdAt: number
  updatedAt: number
}

export interface ExhibitItem extends ExhibitMetadata {
  /** 运行时由 IndexedDB Blob 创建的 ObjectURL（卸载时自动释放） */
  imageUrl: string
  /** 小尺寸缩略图 URL（或复用 imageUrl） */
  thumbUrl: string
  /** 运行时由 IndexedDB audioBlob 创建的 ObjectURL */
  audioUrl?: string
}

export interface PendingPlacementDraft {
  blob: Blob
  previewUrl: string
  thumbUrl: string
  naturalWidth: number
  naturalHeight: number
  aspectRatio: number
  title: string
  date: string
  location: string
  story: string
  frameStyle: FrameStyle
  sizePreset: FrameSizePreset
  scale: number
  audioBlob?: Blob
  audioName?: string
}

export interface ProcessedPhotoResult {
  blob: Blob
  previewUrl: string
  thumbUrl: string
  naturalWidth: number
  naturalHeight: number
  aspectRatio: number
}

const MAX_TEXTURE_EDGE = 1024
const THUMB_MAX_EDGE = 360

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = src
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), type, quality)
  })
}

/**
 * 照片智能压缩与色彩保真管线：
 * - 严格保留原图真实长宽比（naturalWidth / naturalHeight）
 * - 长边最大 1024px，优先 WebP，不支持时回退 JPEG
 * - 同步生成轻量缩略图用于侧边编辑面板与明信片导览卡
 */
export async function processUploadedPhoto(fileOrBlob: Blob): Promise<ProcessedPhotoResult> {
  const tempUrl = URL.createObjectURL(fileOrBlob)
  try {
    const img = await loadHtmlImage(tempUrl)
    const srcW = img.naturalWidth || img.width
    const srcH = img.naturalHeight || img.height
    if (!srcW || !srcH) throw new Error('照片尺寸无效')
    const aspectRatio = srcW / srcH

    const maxDim = Math.max(srcW, srcH)
    const scale = maxDim > MAX_TEXTURE_EDGE ? MAX_TEXTURE_EDGE / maxDim : 1
    const targetW = Math.max(1, Math.round(srcW * scale))
    const targetH = Math.max(1, Math.round(srcH * scale))

    // 统一经 Canvas 规范方向与尺寸
    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    let finalBlob = await canvasToBlob(canvas, 'image/webp', 0.9)
    if (!finalBlob || finalBlob.type !== 'image/webp') {
      finalBlob = await canvasToBlob(canvas, 'image/jpeg', 0.91)
    }
    if (!finalBlob) throw new Error('照片压缩失败')

    // 生成轻量缩略图
    const thumbScale = Math.min(1, THUMB_MAX_EDGE / Math.max(srcW, srcH))
    const tw = Math.max(1, Math.round(srcW * thumbScale))
    const th = Math.max(1, Math.round(srcH * thumbScale))
    const tCanvas = document.createElement('canvas')
    tCanvas.width = tw
    tCanvas.height = th
    const tCtx = tCanvas.getContext('2d')
    let thumbUrl = ''
    if (tCtx) {
      tCtx.imageSmoothingEnabled = true
      tCtx.imageSmoothingQuality = 'high'
      tCtx.drawImage(img, 0, 0, tw, th)
      thumbUrl = tCanvas.toDataURL('image/jpeg', 0.82)
    }

    const previewUrl = URL.createObjectURL(finalBlob)
    return {
      blob: finalBlob,
      previewUrl,
      thumbUrl: thumbUrl || previewUrl,
      naturalWidth: targetW,
      naturalHeight: targetH,
      aspectRatio,
    }
  } finally {
    URL.revokeObjectURL(tempUrl)
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}

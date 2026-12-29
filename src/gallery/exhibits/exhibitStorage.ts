import { openDB, type IDBPDatabase } from 'idb'
import JSZip from 'jszip'
import type { ExhibitItem, ExhibitMetadata } from './types'
import { wallUVToWorld } from './wallSurfaces'
import { blobToDataUrl, dataUrlToBlob } from './imageProcessor'

const DB_NAME = 'shiguang-memory-gallery-db'
const DB_VERSION = 3

const PREFS_STORE = 'preferences'
const EXHIBITS_STORE = 'exhibits'
const PHOTOS_STORE = 'photoBlobs'
const AUDIOS_STORE = 'audioBlobs'
const META_STORE = 'meta'

const SEEDED_FLAG_KEY = 'phase2-seeded-v1'

let dbPromise: Promise<IDBPDatabase> | null = null

export function getGalleryDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(PREFS_STORE)) {
          db.createObjectStore(PREFS_STORE)
        }
        if (!db.objectStoreNames.contains(EXHIBITS_STORE)) {
          db.createObjectStore(EXHIBITS_STORE, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
          db.createObjectStore(PHOTOS_STORE)
        }
        if (!db.objectStoreNames.contains(AUDIOS_STORE)) {
          db.createObjectStore(AUDIOS_STORE)
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE)
        }
      },
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

/**
 * 初次打开展厅时预置 3 幅温暖治愈系摄影示范作品（自动写入 IndexedDB，用户可任意编辑、拖动或删除）
 */
async function seedStarterExhibitsIfFirstVisit(db: IDBPDatabase): Promise<void> {
  const alreadySeeded = await db.get(META_STORE, SEEDED_FLAG_KEY)
  if (alreadySeeded) return

  const existingCount = await db.count(EXHIBITS_STORE)
  if (existingCount > 0) {
    await db.put(META_STORE, true, SEEDED_FLAG_KEY)
    return
  }

  const now = Date.now()
  const samples: Array<{
    samplePath: string
    meta: Omit<ExhibitMetadata, 'position' | 'normal'>
  }> = [
    {
      samplePath: '/gallery-assets/samples/kamakura_sea.jpg',
      meta: {
        id: 'sample-kamakura-sea',
        title: '镰仓午后的海平线',
        date: '2025.04.18',
        location: '镰仓 · 七里滨',
        story:
          '四点半的海风还带着一点暖意，海面上铺开一条细碎的金色光带。\n\n江之电叮当作响从背后经过，远处冲浪的少年坐在板子上等下一道浪。那一刻觉得，原来时间真的可以在某个普通的午后慢下来，温柔地把人包裹住。',
        frameStyle: 'oak',
        sizePreset: 'large',
        scale: 1.0,
        aspectRatio: 1600 / 1200,
        naturalWidth: 1600,
        naturalHeight: 1200,
        wallId: 'central-south',
        wallU: 0.0,
        wallY: 1.56,
        createdAt: now - 3000,
        updatedAt: now - 3000,
      },
    },
    {
      samplePath: '/gallery-assets/samples/afternoon_shadow_study.jpg',
      meta: {
        id: 'sample-afternoon-shadow',
        title: '窗格与叶影的静谧时刻',
        date: '2025.10.06',
        location: '京都 · 哲学者之道',
        story:
          '安静的茶室白墙上，三点钟的阳光穿过木窗格与院子里的青枫枝叶，在微水泥般的墙面上缓缓移动了二十分钟。\n\n什么也没做，只是端着一杯温热的焙茶，听风吹过木屋檐的声音。',
        frameStyle: 'walnut',
        sizePreset: 'medium',
        scale: 1.0,
        aspectRatio: 1200 / 1600,
        naturalWidth: 1200,
        naturalHeight: 1600,
        wallId: 'north',
        wallU: -1.65,
        wallY: 1.56,
        createdAt: now - 2000,
        updatedAt: now - 2000,
      },
    },
    {
      samplePath: '/gallery-assets/samples/misty_dusk_panorama.jpg',
      meta: {
        id: 'sample-misty-dusk',
        title: '薄雾山谷的余晖长卷',
        date: '2026.01.24',
        location: '大理 · 苍山南麓',
        story:
          '一场短暂的午后阵雨过后，云层在山脊后散开，远山一层一层融进温柔的奶油雾色里。\n\n把它装进拉丝香槟金全景画框挂在主墙上，像是给记忆留了一扇永远安静的窗口，无论何时走近都能重新呼吸到那天傍晚的空气。',
        frameStyle: 'champagne-gold',
        sizePreset: 'panorama',
        scale: 1.0,
        aspectRatio: 1800 / 900,
        naturalWidth: 1800,
        naturalHeight: 900,
        wallId: 'north',
        wallU: 1.05,
        wallY: 1.56,
        createdAt: now - 1000,
        updatedAt: now - 1000,
      },
    },
  ]

  for (const item of samples) {
    try {
      const res = await fetch(item.samplePath)
      if (!res.ok) continue
      const blob = await res.blob()
      const position = wallUVToWorld(item.meta.wallId, item.meta.wallU, item.meta.wallY)
      const normal: [number, number, number] = [0, 0, 1]
      const record: ExhibitMetadata = {
        ...item.meta,
        photoSource: 'sample',
        position,
        normal,
      }
      await saveExhibitToDB(record, blob)
    } catch {
      // 若离线或示例图不可达则静默跳过
    }
  }

  await db.put(META_STORE, true, SEEDED_FLAG_KEY)
}

export async function loadAllExhibitsFromDB(): Promise<ExhibitItem[]> {
  const db = await getGalleryDB()
  await seedStarterExhibitsIfFirstVisit(db)

  // 同一事务读取元数据、照片和音频。读取全部成功后才分配 URL，避免中途失败时泄漏。
  const tx = db.transaction([EXHIBITS_STORE, PHOTOS_STORE, AUDIOS_STORE], 'readonly')
  const records = (await tx.objectStore(EXHIBITS_STORE).getAll()) as ExhibitMetadata[]
  records.sort((a, b) => a.createdAt - b.createdAt)
  const blobs = await Promise.all(records.map(({ id }) => Promise.all([
    tx.objectStore(PHOTOS_STORE).get(id) as Promise<Blob | undefined>,
    tx.objectStore(AUDIOS_STORE).get(id) as Promise<Blob | undefined>,
  ])))
  await tx.done

  const items: ExhibitItem[] = []
  for (const [index, rec] of records.entries()) {
    const [blob, audioBlob] = blobs[index]
    if (!blob) continue
    const url = URL.createObjectURL(blob)
    const audioUrl = audioBlob ? URL.createObjectURL(audioBlob) : undefined
    items.push({
      ...rec,
      // 旧版替换保留 sample-* ID，但移除了原始 JPEG，改用压缩后的 WebP。
      photoSource: rec.photoSource ?? (blob.type === 'image/webp' ? 'user' : undefined),
      imageUrl: url,
      thumbUrl: url,
      audioUrl,
    })
  }
  return items
}

export async function saveExhibitToDB(
  meta: ExhibitMetadata,
  photoBlob?: Blob,
  audioBlob?: Blob
): Promise<void> {
  const db = await getGalleryDB()
  // 如果照片写入遇到存储配额限制，对应的元数据也会回滚。
  const tx = db.transaction([EXHIBITS_STORE, PHOTOS_STORE, AUDIOS_STORE], 'readwrite')
  await Promise.all([
    tx.objectStore(EXHIBITS_STORE).put(meta),
    photoBlob && tx.objectStore(PHOTOS_STORE).put(photoBlob, meta.id),
    audioBlob && tx.objectStore(AUDIOS_STORE).put(audioBlob, meta.id),
    tx.done,
  ])
}

export async function saveExhibitAudioToDB(id: string, audioBlob: Blob): Promise<void> {
  const db = await getGalleryDB()
  await db.put(AUDIOS_STORE, audioBlob, id)
}

export async function deleteExhibitAudioFromDB(id: string): Promise<void> {
  const db = await getGalleryDB()
  await db.delete(AUDIOS_STORE, id)
}

export async function deleteExhibitFromDB(id: string): Promise<void> {
  const db = await getGalleryDB()
  const tx = db.transaction([EXHIBITS_STORE, PHOTOS_STORE, AUDIOS_STORE], 'readwrite')
  await Promise.all([
    tx.objectStore(EXHIBITS_STORE).delete(id),
    tx.objectStore(PHOTOS_STORE).delete(id),
    tx.objectStore(AUDIOS_STORE).delete(id),
    tx.done,
  ])
}

/**
 * 一键重置为初始 3 幅示范展品（清空用户展品与音频并重新写入默认示例）
 */
export async function resetDefaultExhibitsInDB(): Promise<ExhibitItem[]> {
  const db = await getGalleryDB()
  await db.clear(EXHIBITS_STORE)
  await db.clear(PHOTOS_STORE)
  await db.clear(AUDIOS_STORE)
  await db.delete(META_STORE, SEEDED_FLAG_KEY)
  return loadAllExhibitsFromDB()
}

// ============================================================
// 整个回忆展厅备份导出（.zip / .json，含照片与单张绑定语音/音乐）与一键导入恢复
// ============================================================

export interface GalleryBackupManifest {
  app: 'shiguang-memory-gallery'
  schemaVersion: 2 | 3
  exportedAt: string
  preferences?: Record<string, unknown>
  exhibits: Array<
    ExhibitMetadata & {
      photoFile?: string
      photoDataUrl?: string
      audioFile?: string
      audioDataUrl?: string
    }
  >
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function dateStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

function guessAudioExt(blob: Blob, name?: string): string {
  const m = name?.toLowerCase().match(/\.(mp3|wav|m4a|ogg|webm|aac|flac)$/)
  if (m) return m[1]
  if (blob.type.includes('wav')) return 'wav'
  if (blob.type.includes('ogg')) return 'ogg'
  if (blob.type.includes('webm')) return 'webm'
  if (blob.type.includes('mp4') || blob.type.includes('m4a')) return 'm4a'
  return 'mp3'
}

export async function exportGalleryAsZip(preferences?: Record<string, unknown>): Promise<number> {
  const db = await getGalleryDB()
  const records = (await db.getAll(EXHIBITS_STORE)) as ExhibitMetadata[]

  const zip = new JSZip()
  const photosFolder = zip.folder('photos')
  const audioFolder = zip.folder('audio')
  const manifestExhibits: GalleryBackupManifest['exhibits'] = []

  for (const rec of records) {
    const blob = (await db.get(PHOTOS_STORE, rec.id)) as Blob | undefined
    if (!blob) continue
    const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg'
    const relPath = `photos/${rec.id}.${ext}`
    photosFolder?.file(`${rec.id}.${ext}`, blob)

    let audioFile: string | undefined
    const aBlob = (await db.get(AUDIOS_STORE, rec.id)) as Blob | undefined
    if (aBlob) {
      const aExt = guessAudioExt(aBlob, rec.audioName)
      audioFile = `audio/${rec.id}.${aExt}`
      audioFolder?.file(`${rec.id}.${aExt}`, aBlob)
    }

    manifestExhibits.push({
      ...rec,
      photoFile: relPath,
      audioFile,
    })
  }

  const manifest: GalleryBackupManifest = {
    app: 'shiguang-memory-gallery',
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    preferences,
    exhibits: manifestExhibits,
  }

  zip.file('manifest.json', JSON.stringify(manifest, null, 2))
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  triggerDownload(zipBlob, `拾光记忆馆-展厅备份-${dateStamp()}.zip`)
  return manifestExhibits.length
}

export async function exportGalleryAsJson(preferences?: Record<string, unknown>): Promise<number> {
  const db = await getGalleryDB()
  const records = (await db.getAll(EXHIBITS_STORE)) as ExhibitMetadata[]
  const manifestExhibits: GalleryBackupManifest['exhibits'] = []

  for (const rec of records) {
    const blob = (await db.get(PHOTOS_STORE, rec.id)) as Blob | undefined
    if (!blob) continue
    const dataUrl = await blobToDataUrl(blob)
    const aBlob = (await db.get(AUDIOS_STORE, rec.id)) as Blob | undefined
    const audioDataUrl = aBlob ? await blobToDataUrl(aBlob) : undefined

    manifestExhibits.push({
      ...rec,
      photoDataUrl: dataUrl,
      audioDataUrl,
    })
  }

  const manifest: GalleryBackupManifest = {
    app: 'shiguang-memory-gallery',
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    preferences,
    exhibits: manifestExhibits,
  }

  const jsonBlob = new Blob([JSON.stringify(manifest, null, 2)], {
    type: 'application/json;charset=utf-8',
  })
  triggerDownload(jsonBlob, `拾光记忆馆-展厅备份-${dateStamp()}.json`)
  return manifestExhibits.length
}

export async function importGalleryBackupFile(
  file: File,
  mode: 'replace' | 'merge' = 'replace'
): Promise<{ importedCount: number; preferences?: Record<string, unknown> }> {
  const db = await getGalleryDB()
  const isZip =
    file.name.toLowerCase().endsWith('.zip') ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed'

  let manifest: GalleryBackupManifest
  const photoMap = new Map<string, Blob>()
  const audioMap = new Map<string, Blob>()

  if (isZip) {
    const zip = await JSZip.loadAsync(file)
    const manifestEntry = zip.file('manifest.json')
    if (!manifestEntry) {
      throw new Error('备份压缩包中未找到 manifest.json')
    }
    manifest = JSON.parse(await manifestEntry.async('string')) as GalleryBackupManifest

    for (const ex of manifest.exhibits || []) {
      if (ex.photoFile) {
        const photoEntry = zip.file(ex.photoFile)
        if (photoEntry) photoMap.set(ex.id, await photoEntry.async('blob'))
      } else if (ex.photoDataUrl) {
        photoMap.set(ex.id, await dataUrlToBlob(ex.photoDataUrl))
      }

      if (ex.audioFile) {
        const audioEntry = zip.file(ex.audioFile)
        if (audioEntry) audioMap.set(ex.id, await audioEntry.async('blob'))
      } else if (ex.audioDataUrl) {
        audioMap.set(ex.id, await dataUrlToBlob(ex.audioDataUrl))
      }
    }
  } else {
    const text = await file.text()
    manifest = JSON.parse(text) as GalleryBackupManifest
    for (const ex of manifest.exhibits || []) {
      if (ex.photoDataUrl) photoMap.set(ex.id, await dataUrlToBlob(ex.photoDataUrl))
      if (ex.audioDataUrl) audioMap.set(ex.id, await dataUrlToBlob(ex.audioDataUrl))
    }
  }

  if (manifest.app !== 'shiguang-memory-gallery' || !Array.isArray(manifest.exhibits)) {
    throw new Error('文件格式不匹配「拾光记忆馆」展厅备份规范')
  }

  if (mode === 'replace') {
    await db.clear(EXHIBITS_STORE)
    await db.clear(PHOTOS_STORE)
    await db.clear(AUDIOS_STORE)
  }

  let importedCount = 0
  for (const ex of manifest.exhibits) {
    const blob = photoMap.get(ex.id)
    if (!blob) continue
    const { photoFile: _pf, photoDataUrl: _pd, audioFile: _af, audioDataUrl: _ad, ...cleanMeta } = ex
    await db.put(EXHIBITS_STORE, cleanMeta)
    await db.put(PHOTOS_STORE, blob, cleanMeta.id)
    const aBlob = audioMap.get(ex.id)
    if (aBlob) await db.put(AUDIOS_STORE, aBlob, cleanMeta.id)
    importedCount++
  }

  await db.put(META_STORE, true, SEEDED_FLAG_KEY)
  return { importedCount, preferences: manifest.preferences }
}

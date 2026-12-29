import { create } from 'zustand'
import {
  computeFrameDimensions,
  type ExhibitItem,
  type ExhibitMetadata,
  type FrameSizePreset,
  type FrameStyle,
  type HangableWallId,
  type PendingPlacementDraft,
} from '../exhibits/types'
import {
  deleteExhibitAudioFromDB,
  deleteExhibitFromDB,
  loadAllExhibitsFromDB,
  resetDefaultExhibitsInDB,
  saveExhibitToDB,
} from '../exhibits/exhibitStorage'
import { processUploadedPhoto } from '../exhibits/imageProcessor'
import {
  WALL_SURFACES,
  computeInspectCameraPose,
  findAutoPlacement,
  wallUVToWorld,
} from '../exhibits/wallSurfaces'
import { useGalleryStore } from './useGalleryStore'

export type CurateMode = 'idle' | 'placing' | 'dragging'

// 旧版本用示范画框的 ID 直接替换照片，不能只按 ID 前缀过滤用户照片。
const legacySamples: Record<string, [number, number]> = {
  'sample-kamakura-sea': [1600, 1200],
  'sample-afternoon-shadow': [1200, 1600],
  'sample-misty-dusk': [1800, 900],
}

export function isUserPhoto(item: ExhibitItem): boolean {
  if (item.photoSource) return item.photoSource === 'user'
  const original = legacySamples[item.id]
  return !original || item.naturalWidth !== original[0] || item.naturalHeight !== original[1]
}

const WALL_TOUR_ORDER: Record<HangableWallId, number> = {
  'central-south': 0,
  north: 1,
  'central-north': 2,
  west: 3,
  'south-right': 4,
}

/**
 * 按真实美术馆动线对展品排序（中央展墙正面 -> 北主墙 -> 中央背面 -> 左展墙 -> 南右墙），用于自动巡展
 */
export function sortExhibitsForTour(list: ExhibitItem[]): ExhibitItem[] {
  return [...list].sort((a, b) => {
    const wa = WALL_TOUR_ORDER[a.wallId] ?? 9
    const wb = WALL_TOUR_ORDER[b.wallId] ?? 9
    if (wa !== wb) return wa - wb
    return a.wallU - b.wallU
  })
}

interface ExhibitStoreState {
  exhibits: ExhibitItem[]
  hydrated: boolean

  /** Phase 3：电影感聚焦看画模式（开启景深虚化 + 复古纸质明信片导览卡 + 自动巡展） */
  focusedId: string | null
  /** Phase 2：策展编辑模式（打开右侧细部调校/换框/缩放/改文本抽屉） */
  selectedId: string | null
  /** 自动导览巡展开关 */
  tourActive: boolean
  /** 策展交互模式 */
  curateMode: CurateMode
  placementDraft: PendingPlacementDraft | null
  draggingExhibitId: string | null
  uploadModalOpen: boolean
  droppedFile: File | null
  toastMessage: string | null

  hydrateExhibits: () => Promise<void>
  releaseExhibits: () => void
  addPhotos: (files: File[]) => Promise<{ added: ExhibitItem[]; failed: number }>
  openUploadModal: (droppedFile?: File | null) => void
  closeUploadModal: () => void
  startPlacement: (draft: PendingPlacementDraft) => void
  cancelCurateMode: () => void

  commitPlacement: (params: {
    wallId: HangableWallId
    wallU: number
    wallY: number
    position: [number, number, number]
    normal: [number, number, number]
  }) => Promise<ExhibitItem | null>

  /** 观展点击画作：丝滑曲线运镜聚焦看画 + 开启景深 + 弹出复古明信片导览卡 */
  focusExhibit: (id: string, keepTour?: boolean) => void
  exitFocusMode: () => void
  stepTourExhibit: (delta: 1 | -1) => void
  toggleAutoTour: () => void
  startAutoTourFromFirst: () => void

  /** 切换至画作编辑抽屉（换框/缩放/墙面拖动/删除） */
  selectExhibitForEdit: (id: string | null) => void
  /** 兼容方法：默认触发观展聚焦 */
  selectExhibit: (id: string | null) => void
  startDraggingExhibit: (id: string) => void
  finishDraggingExhibit: (params: {
    id: string
    wallId: HangableWallId
    wallU: number
    wallY: number
    position: [number, number, number]
    normal: [number, number, number]
  }) => Promise<void>

  updateExhibit: (
    id: string,
    patch: Partial<
      Pick<
        ExhibitMetadata,
        'title' | 'date' | 'location' | 'story' | 'frameStyle' | 'sizePreset' | 'scale'
      >
    >
  ) => Promise<void>

  /** 为任意已有相框更换本地照片，压缩至长边 ≤1024px，按真实宽高比重算相框。 */
  replaceExhibitPhoto: (id: string, fileOrBlob: File | Blob) => Promise<void>
  resetDefaultExhibits: () => Promise<void>
  attachExhibitAudio: (id: string, audioBlob: Blob, audioName: string) => Promise<void>
  removeExhibitAudio: (id: string) => Promise<void>
  deleteExhibit: (id: string) => Promise<void>
  reloadFromDB: () => Promise<void>
  showToast: (msg: string) => void
}

let toastTimer: number | null = null

// 同一队列串行分配墙位、写入和卸载，避免拖入多个批次时抢占同一位置，
// 也避免访问 IndexedDB 尚未完成时退出展厅导致悬空的 Blob URL。
let pending = Promise.resolve()
let session = 0

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const result = pending.then(run)
  pending = result.then(() => undefined, () => undefined)
  return result
}

async function ensureLoaded(): Promise<void> {
  if (useExhibitStore.getState().hydrated) return
  const exhibits = await loadAllExhibitsFromDB()
  useExhibitStore.setState({ exhibits, hydrated: true })
}

function releaseUrls(items: ExhibitItem[]) {
  for (const item of items) {
    if (item.imageUrl.startsWith('blob:')) URL.revokeObjectURL(item.imageUrl)
    if (item.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(item.audioUrl)
  }
}

export const useExhibitStore = create<ExhibitStoreState>((set, get) => ({
  exhibits: [],
  hydrated: false,
  focusedId: null,
  selectedId: null,
  tourActive: false,
  curateMode: 'idle',
  placementDraft: null,
  draggingExhibitId: null,
  uploadModalOpen: false,
  droppedFile: null,
  toastMessage: null,

  showToast: (msg) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer)
    set({ toastMessage: msg })
    toastTimer = window.setTimeout(() => {
      set({ toastMessage: null })
      toastTimer = null
    }, 3200)
  },

  hydrateExhibits: () => {
    session++
    return enqueue(ensureLoaded)
  },

  releaseExhibits: () => {
    const leaving = session
    void enqueue(async () => {
      if (leaving !== session) return // StrictMode 重挂载或已再次进入展厅
      get().cancelCurateMode()
      get().closeUploadModal()
      get().selectExhibit(null)
      releaseUrls(get().exhibits)
      if (toastTimer !== null) window.clearTimeout(toastTimer)
      toastTimer = null
      set({ exhibits: [], hydrated: false, toastMessage: null })
    })
  },

  addPhotos: (files) => enqueue(async () => {
    await ensureLoaded()
    const added: ExhibitItem[] = []
    // 一次只解码一张，单张损坏或配额不足都不影响已经保存的照片。
    for (const file of files) {
      if (file.type && !file.type.startsWith('image/')) continue
      const placement = findAutoPlacement(get().exhibits)
      if (!placement) break
      let preview: string | undefined
      try {
        const photo = await processUploadedPhoto(file)
        preview = photo.previewUrl
        const now = Date.now()
        const meta: ExhibitMetadata = {
          id: `mem-${now}-${Math.random().toString(36).slice(2, 9)}`,
          photoSource: 'user',
          title: file.name.replace(/\.[^/.]+$/, '').trim().slice(0, 60) || '未命名拾光',
          date: new Date(file.lastModified || now).toLocaleDateString('sv-SE').replace(/-/g, '.'),
          location: '',
          story: '',
          frameStyle: 'champagne-gold',
          sizePreset: 'small',
          scale: 1,
          aspectRatio: photo.aspectRatio,
          naturalWidth: photo.naturalWidth,
          naturalHeight: photo.naturalHeight,
          ...placement,
          createdAt: now,
          updatedAt: now,
        }
        await saveExhibitToDB(meta, photo.blob)
        const item: ExhibitItem = { ...meta, imageUrl: preview, thumbUrl: photo.thumbUrl }
        added.push(item)
        set((s) => ({ exhibits: [...s.exhibits, item] }))
      } catch (error) {
        if (preview) URL.revokeObjectURL(preview)
        console.warn('有一张照片未能保存到展厅', error)
      }
    }
    return { added, failed: files.length - added.length }
  }),

  reloadFromDB: () => enqueue(async () => {
    const prev = get().exhibits
    const loaded = await loadAllExhibitsFromDB()
    set({
      exhibits: loaded,
      hydrated: true,
      focusedId: null,
      selectedId: null,
      tourActive: false,
      curateMode: 'idle',
      draggingExhibitId: null,
    })
    window.setTimeout(() => releaseUrls(prev), 800)
  }),

  openUploadModal: (droppedFile = null) => {
    get().cancelCurateMode()
    set({
      uploadModalOpen: true,
      droppedFile,
      focusedId: null,
      selectedId: null,
      tourActive: false,
      curateMode: 'idle',
      draggingExhibitId: null,
    })
  },

  closeUploadModal: () => set({ uploadModalOpen: false, droppedFile: null }),

  startPlacement: (draft) =>
    set({
      uploadModalOpen: false,
      droppedFile: null,
      focusedId: null,
      selectedId: null,
      tourActive: false,
      curateMode: 'placing',
      placementDraft: draft,
      draggingExhibitId: null,
    }),

  cancelCurateMode: () => {
    const draft = get().placementDraft
    if (draft?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(draft.previewUrl)
    }
    set({
      curateMode: 'idle',
      placementDraft: null,
      draggingExhibitId: null,
    })
  },

  commitPlacement: ({ wallId, wallU, wallY, position, normal }) => enqueue(async () => {
    const draft = get().placementDraft
    if (!draft) return null

    const now = Date.now()
    const id = `mem-${now}-${Math.random().toString(36).slice(2, 7)}`
    const meta: ExhibitMetadata = {
      id,
      photoSource: 'user',
      title: draft.title.trim() || '未命名拾光',
      date: draft.date.trim() || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      location: draft.location.trim(),
      story: draft.story.trim(),
      frameStyle: draft.frameStyle,
      sizePreset: draft.sizePreset,
      scale: draft.scale,
      aspectRatio: draft.aspectRatio,
      naturalWidth: draft.naturalWidth,
      naturalHeight: draft.naturalHeight,
      wallId,
      wallU,
      wallY,
      position,
      normal,
      audioName: draft.audioName,
      createdAt: now,
      updatedAt: now,
    }

    try {
      await saveExhibitToDB(meta, draft.blob, draft.audioBlob)
    } catch {
      get().showToast('照片未能保存，请检查浏览器存储空间后重试')
      return null
    }
    const audioUrl = draft.audioBlob ? URL.createObjectURL(draft.audioBlob) : undefined

    const stillPlacing = get().placementDraft === draft
    const imageUrl = stillPlacing ? draft.previewUrl : URL.createObjectURL(draft.blob)
    const item: ExhibitItem = {
      ...meta,
      imageUrl,
      thumbUrl: draft.thumbUrl === draft.previewUrl ? imageUrl : draft.thumbUrl,
      audioUrl,
    }

    set((s) => ({
      exhibits: [...s.exhibits, item],
      ...(stillPlacing && {
        curateMode: 'idle' as const,
        placementDraft: null,
        selectedId: item.id,
        focusedId: null,
      }),
    }))
    get().showToast(`已将「${item.title}」挂至${WALL_SURFACES[wallId].label}`)
    return item
  }),

  focusExhibit: (id, keepTour = false) => {
    if (get().curateMode !== 'idle') return
    const target = get().exhibits.find((e) => e.id === id)
    if (!target) return

    set((s) => ({
      focusedId: id,
      selectedId: null,
      tourActive: keepTour ? s.tourActive : false,
    }))

    const pose = computeInspectCameraPose(target)
    useGalleryStore.getState().requestFocusPose(pose.camPos, pose.target, true)
  },

  exitFocusMode: () =>
    set({
      focusedId: null,
      tourActive: false,
    }),

  stepTourExhibit: (delta) => {
    const ordered = sortExhibitsForTour(get().exhibits)
    if (ordered.length === 0) return
    const currentId = get().focusedId ?? get().selectedId
    const idx = currentId ? ordered.findIndex((e) => e.id === currentId) : -1
    const nextIdx =
      idx === -1
        ? 0
        : (idx + delta + ordered.length) % ordered.length
    const next = ordered[nextIdx]
    get().focusExhibit(next.id, get().tourActive)
  },

  toggleAutoTour: () => {
    const state = get()
    if (state.tourActive) {
      set({ tourActive: false })
      return
    }
    const ordered = sortExhibitsForTour(state.exhibits)
    if (ordered.length === 0) {
      state.showToast('当前展厅尚未悬挂画作，先点击「策展挂画」吧')
      return
    }
    set({ tourActive: true, selectedId: null })
    if (!state.focusedId) {
      get().focusExhibit(ordered[0].id, true)
    }
  },

  startAutoTourFromFirst: () => {
    const ordered = sortExhibitsForTour(get().exhibits)
    if (ordered.length === 0) {
      get().showToast('当前展厅尚未悬挂画作')
      return
    }
    set({ tourActive: true, selectedId: null })
    get().focusExhibit(ordered[0].id, true)
  },

  selectExhibitForEdit: (id) => {
    if (get().curateMode === 'placing') return
    set({
      selectedId: id,
      focusedId: null,
      tourActive: false,
      curateMode: 'idle',
      draggingExhibitId: null,
    })
  },

  selectExhibit: (id) => {
    if (id === null) {
      set({ selectedId: null, focusedId: null, tourActive: false })
      return
    }
    // 若当前已在编辑某幅画，点击其他画作继续编辑；否则进入电影感观展聚焦模式
    if (get().selectedId !== null) {
      get().selectExhibitForEdit(id)
    } else {
      get().focusExhibit(id, false)
    }
  },

  startDraggingExhibit: (id) => {
    set({
      selectedId: id,
      focusedId: null,
      tourActive: false,
      curateMode: 'dragging',
      draggingExhibitId: id,
    })
  },

  finishDraggingExhibit: ({ id, wallId, wallU, wallY, position, normal }) => enqueue(async () => {
    const existing = get().exhibits.find((e) => e.id === id)
    if (!existing) {
      set({ curateMode: 'idle', draggingExhibitId: null })
      return
    }

    const updatedItem: ExhibitItem = {
      ...existing,
      wallId,
      wallU,
      wallY,
      position,
      normal,
      updatedAt: Date.now(),
    }

    const { imageUrl: _iu, thumbUrl: _tu, audioUrl: _au, ...meta } = updatedItem
    await saveExhibitToDB(meta)

    set((s) => ({
      exhibits: s.exhibits.map((e) => (e.id === id ? updatedItem : e)),
      curateMode: 'idle',
      draggingExhibitId: null,
      selectedId: id,
    }))
    get().showToast(`已更新「${updatedItem.title}」位置并自动校准顶灯`)
  }),

  updateExhibit: (id, patch) => enqueue(async () => {
    const existing = get().exhibits.find((e) => e.id === id)
    if (!existing) return

    const nextSizePreset = patch.sizePreset ?? existing.sizePreset
    const nextScale = patch.scale ?? existing.scale
    const dims = computeFrameDimensions(nextSizePreset, existing.aspectRatio, nextScale)
    const spec = WALL_SURFACES[existing.wallId]

    // 尺寸变化时同步安全钳制墙面边界，避免铭牌或框边超出墙面
    const minU = spec.uBounds[0] + dims.outerW / 2 + 0.04
    const maxU = spec.uBounds[1] - dims.outerW / 2 - 0.215
    const minY = spec.yBounds[0] + dims.outerH / 2
    const maxY = spec.yBounds[1] - dims.outerH / 2
    const clampedU = Math.min(Math.max(existing.wallU, Math.min(minU, maxU)), Math.max(minU, maxU))
    const clampedY = Math.min(Math.max(existing.wallY, Math.min(minY, maxY)), Math.max(minY, maxY))
    const pos = wallUVToWorld(existing.wallId, clampedU, clampedY)

    const updatedItem: ExhibitItem = {
      ...existing,
      ...patch,
      wallU: clampedU,
      wallY: clampedY,
      position: pos,
      normal: [spec.normal.x, spec.normal.y, spec.normal.z],
      updatedAt: Date.now(),
    }

    const { imageUrl: _iu, thumbUrl: _tu, audioUrl: _au, ...meta } = updatedItem
    await saveExhibitToDB(meta)

    set((s) => ({
      exhibits: s.exhibits.map((e) => (e.id === id ? updatedItem : e)),
    }))
  }),

  replaceExhibitPhoto: (id, fileOrBlob) => enqueue(async () => {
    const existing = get().exhibits.find((e) => e.id === id)
    if (!existing) return

    const processed = await processUploadedPhoto(fileOrBlob)
    const prevImageUrl = existing.imageUrl

    // 按新照片的真实长宽比重算相框、白色卡纸和防眩玻璃尺寸，并重新安全约束墙面坐标防出界
    const dims = computeFrameDimensions(existing.sizePreset, processed.aspectRatio, existing.scale)
    const spec = WALL_SURFACES[existing.wallId]
    const minU = spec.uBounds[0] + dims.outerW / 2 + 0.04
    const maxU = spec.uBounds[1] - dims.outerW / 2 - 0.215
    const minY = spec.yBounds[0] + dims.outerH / 2
    const maxY = spec.yBounds[1] - dims.outerH / 2
    const clampedU = Math.min(Math.max(existing.wallU, Math.min(minU, maxU)), Math.max(minU, maxU))
    const clampedY = Math.min(Math.max(existing.wallY, Math.min(minY, maxY)), Math.max(minY, maxY))
    const pos = wallUVToWorld(existing.wallId, clampedU, clampedY)

    const updatedItem: ExhibitItem = {
      ...existing,
      photoSource: 'user',
      aspectRatio: processed.aspectRatio,
      naturalWidth: processed.naturalWidth,
      naturalHeight: processed.naturalHeight,
      wallU: clampedU,
      wallY: clampedY,
      position: pos,
      normal: [spec.normal.x, spec.normal.y, spec.normal.z],
      imageUrl: processed.previewUrl,
      thumbUrl: processed.thumbUrl,
      updatedAt: Date.now(),
    }

    const { imageUrl: _iu, thumbUrl: _tu, audioUrl: _au, ...meta } = updatedItem
    try {
      await saveExhibitToDB(meta, processed.blob)
    } catch (error) {
      URL.revokeObjectURL(processed.previewUrl)
      throw error
    }

    set((s) => ({
      exhibits: s.exhibits.map((e) => (e.id === id ? updatedItem : e)),
    }))

    // 延迟释放旧 ObjectURL，确保 PhotoFrame 卸载旧纹理后不出现闪烁
    if (prevImageUrl.startsWith('blob:')) {
      window.setTimeout(() => URL.revokeObjectURL(prevImageUrl), 800)
    }

    get().showToast(
      `已更换「${updatedItem.title}」照片（${Math.round(dims.outerW * 100)}×${Math.round(
        dims.outerH * 100
      )}cm）并持久化保存`
    )
  }),

  resetDefaultExhibits: () => enqueue(async () => {
    const prev = get().exhibits
    const fresh = await resetDefaultExhibitsInDB()
    set({
      exhibits: fresh,
      hydrated: true,
      focusedId: null,
      selectedId: null,
      tourActive: false,
      curateMode: 'idle',
      draggingExhibitId: null,
    })
    window.setTimeout(() => releaseUrls(prev), 800)
    get().showToast('已重置为默认 3 幅示范展品')
  }),

  attachExhibitAudio: (id, audioBlob, audioName) => enqueue(async () => {
    const existing = get().exhibits.find((e) => e.id === id)
    if (!existing) return

    const prevAudioUrl = existing.audioUrl

    const updatedItem: ExhibitItem = {
      ...existing,
      audioName,
      updatedAt: Date.now(),
    }

    const { imageUrl: _iu, thumbUrl: _tu, audioUrl: _au, ...meta } = updatedItem
    await saveExhibitToDB(meta, undefined, audioBlob)
    updatedItem.audioUrl = URL.createObjectURL(audioBlob)

    set((s) => ({
      exhibits: s.exhibits.map((e) => (e.id === id ? updatedItem : e)),
    }))
    if (prevAudioUrl?.startsWith('blob:')) {
      window.setTimeout(() => URL.revokeObjectURL(prevAudioUrl), 500)
    }
    get().showToast(`已为「${updatedItem.title}」绑定记忆音频，走近即可轻柔聆听`)
  }),

  removeExhibitAudio: (id) => enqueue(async () => {
    const existing = get().exhibits.find((e) => e.id === id)
    if (!existing) return

    await deleteExhibitAudioFromDB(id)
    const prevAudioUrl = existing.audioUrl

    const updatedItem: ExhibitItem = {
      ...existing,
      audioName: undefined,
      audioUrl: undefined,
      updatedAt: Date.now(),
    }

    const { imageUrl: _iu, thumbUrl: _tu, audioUrl: _au, ...meta } = updatedItem
    await saveExhibitToDB(meta)

    set((s) => ({
      exhibits: s.exhibits.map((e) => (e.id === id ? updatedItem : e)),
    }))
    if (prevAudioUrl?.startsWith('blob:')) {
      window.setTimeout(() => URL.revokeObjectURL(prevAudioUrl), 500)
    }
    get().showToast(`已解绑「${updatedItem.title}」的音频片段`)
  }),

  deleteExhibit: (id) => enqueue(async () => {
    const target = get().exhibits.find((e) => e.id === id)
    await deleteExhibitFromDB(id)

    set((s) => ({
      exhibits: s.exhibits.filter((e) => e.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
      focusedId: s.focusedId === id ? null : s.focusedId,
      tourActive: s.focusedId === id ? false : s.tourActive,
      curateMode: s.draggingExhibitId === id ? 'idle' : s.curateMode,
      draggingExhibitId: s.draggingExhibitId === id ? null : s.draggingExhibitId,
    }))

    if (target?.imageUrl.startsWith('blob:')) {
      window.setTimeout(() => URL.revokeObjectURL(target.imageUrl), 600)
    }
    if (target?.audioUrl?.startsWith('blob:')) {
      window.setTimeout(() => URL.revokeObjectURL(target.audioUrl!), 600)
    }
    if (target) {
      get().showToast(`已移除「${target.title}」`)
    }
  }),
}))

export type { FrameStyle, FrameSizePreset }

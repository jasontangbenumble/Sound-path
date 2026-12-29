import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Music,
  Pause,
  Play,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { FRAME_STYLES, computeFrameDimensions } from '../exhibits/types'
import { WALL_SURFACES } from '../exhibits/wallSurfaces'
import { sortExhibitsForTour, useExhibitStore } from '../store/useExhibitStore'
import { useGalleryStore } from '../store/useGalleryStore'

const AUTO_TOUR_INTERVAL_MS = 8500

/**
 * Phase 3 · 复古纸质明信片 / 美术馆导览卡
 * - 电影感聚焦看画时优雅浮现于屏幕右侧
 * - 真实 3D 翻面动效（正面：美术馆典藏明信片与音频绑定；背面：复古邮戳与手写体回忆长文）
 * - 支持「上一幅 / 下一幅」与全自动曲线穿梭巡展
 */
export function PostcardGuideCard() {
  const exhibits = useExhibitStore((s) => s.exhibits)
  const focusedId = useExhibitStore((s) => s.focusedId)
  const tourActive = useExhibitStore((s) => s.tourActive)
  const exitFocusMode = useExhibitStore((s) => s.exitFocusMode)
  const stepTourExhibit = useExhibitStore((s) => s.stepTourExhibit)
  const toggleAutoTour = useExhibitStore((s) => s.toggleAutoTour)
  const selectExhibitForEdit = useExhibitStore((s) => s.selectExhibitForEdit)
  const replaceExhibitPhoto = useExhibitStore((s) => s.replaceExhibitPhoto)
  const attachExhibitAudio = useExhibitStore((s) => s.attachExhibitAudio)
  const removeExhibitAudio = useExhibitStore((s) => s.removeExhibitAudio)
  const showToast = useExhibitStore((s) => s.showToast)

  const soundEnabled = useGalleryStore((s) => s.soundEnabled)
  const setSoundEnabled = useGalleryStore((s) => s.setSoundEnabled)

  const [flipped, setFlipped] = useState(false)
  const [manualPlaying, setManualPlaying] = useState(false)
  const [replacingPhoto, setReplacingPhoto] = useState(false)
  const [photoDragOver, setPhotoDragOver] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const manualAudioRef = useRef<HTMLAudioElement | null>(null)

  const orderedExhibits = useMemo(() => sortExhibitsForTour(exhibits), [exhibits])
  const currentIndex = useMemo(
    () => (focusedId ? orderedExhibits.findIndex((e) => e.id === focusedId) : -1),
    [orderedExhibits, focusedId]
  )
  const exhibit = currentIndex >= 0 ? orderedExhibits[currentIndex] : null

  // 切换画作时自动翻回正面并停止手动试听器
  useEffect(() => {
    setFlipped(false)
    if (manualAudioRef.current) {
      manualAudioRef.current.pause()
      manualAudioRef.current = null
    }
    setManualPlaying(false)
  }, [focusedId])

  // 自动导览巡展计时器：每 8.5 秒平滑曲线运镜穿梭至下一幅画
  useEffect(() => {
    if (!tourActive || !focusedId || orderedExhibits.length <= 1) return
    const timer = window.setTimeout(() => {
      stepTourExhibit(1)
    }, AUTO_TOUR_INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [tourActive, focusedId, orderedExhibits.length, stepTourExhibit])

  // 卸载清理手动试听音频
  useEffect(() => {
    return () => {
      if (manualAudioRef.current) {
        manualAudioRef.current.pause()
        manualAudioRef.current = null
      }
    }
  }, [])

  if (!exhibit) return null

  const dims = computeFrameDimensions(exhibit.sizePreset, exhibit.aspectRatio, exhibit.scale)
  const catalogNo = `${String(currentIndex + 1).padStart(2, '0')} / ${String(
    orderedExhibits.length
  ).padStart(2, '0')}`

  const handleBindAudioFile = async (file: File) => {
    if (!file.type.startsWith('audio/')) return
    await attachExhibitAudio(exhibit.id, file, file.name)
    if (!soundEnabled) {
      setSoundEnabled(true)
    }
  }

  const handleReplacePhotoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('请选择 JPG、PNG 或 WebP 格式的照片')
      return
    }
    setReplacingPhoto(true)
    try {
      await replaceExhibitPhoto(exhibit.id, file)
    } catch {
      showToast('照片替换失败，请换一张图片重试')
    } finally {
      setReplacingPhoto(false)
    }
  }

  const handleToggleManualAudio = () => {
    if (!exhibit.audioUrl) return
    if (soundEnabled) {
      // 若全局空间音景已开启，SpatialExhibitAudio 已自动轻柔播放该画作音频
      setSoundEnabled(false)
      return
    }
    if (manualPlaying && manualAudioRef.current) {
      manualAudioRef.current.pause()
      setManualPlaying(false)
    } else {
      const a = manualAudioRef.current ?? new Audio(exhibit.audioUrl)
      a.loop = true
      a.volume = 0.72
      manualAudioRef.current = a
      void a.play().then(() => setManualPlaying(true)).catch(() => {})
    }
  }

  const isAudioActive = Boolean(exhibit.audioUrl && (soundEnabled || manualPlaying))

  return (
    <aside className="pointer-events-auto fixed bottom-20 right-5 top-20 z-30 flex w-[368px] max-w-[calc(100vw-2.5rem)] flex-col justify-center gap-3 sm:bottom-24 sm:right-7 sm:top-24">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void handleReplacePhotoFile(f)
          e.target.value = ''
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void handleBindAudioFile(f)
          e.target.value = ''
        }}
      />

      {/* 3D 翻面复古纸质明信片主体 */}
      <div className="postcard-scene h-[476px] max-h-[68vh] w-full">
        <div className={`postcard-inner ${flipped ? 'is-flipped' : ''}`}>
          {/* ==================== 正面：美术馆明信片导览卡 ==================== */}
          <div className="postcard-face vintage-paper flex flex-col overflow-hidden rounded-2xl p-5 text-[#2d2219]">
            {/* 顶部馆藏编号与复古邮戳 */}
            <div className="flex items-center justify-between border-b border-[#8e6f4c]/25 pb-2.5">
              <div>
                <div className="text-[9px] font-semibold tracking-[0.26em] text-[#7c5f41]">
                  SHIGUANG MEMORY ARCHIVE
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#5e4731]">
                  CATALOG NO. {catalogNo}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* 复古圆形馆藏印章 */}
                <div className="flex h-10 w-10 -rotate-12 flex-col items-center justify-center rounded-full border border-dashed border-[#a16c3e]/65 text-[8px] font-medium leading-tight text-[#8f5c32]">
                  <span>拾光</span>
                  <span className="font-mono text-[7px]">EXHIBITION</span>
                </div>
                <button
                  type="button"
                  onClick={exitFocusMode}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#8e6f4c]/25 text-[#5c4530] transition hover:bg-[#8e6f4c]/15"
                  title="退出聚焦看画 (ESC)"
                  aria-label="退出聚焦看画"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 中央复古卡纸微缩画作预览（支持点击翻面，或直接拖拽/点击按钮「更换照片」） */}
            <div
              onClick={() => setFlipped(true)}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                  e.preventDefault()
                  e.stopPropagation()
                  setPhotoDragOver(true)
                }
              }}
              onDragLeave={() => setPhotoDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setPhotoDragOver(false)
                const f = e.dataTransfer.files?.[0]
                if (f) void handleReplacePhotoFile(f)
              }}
              className={`group relative my-3.5 flex flex-1 cursor-pointer items-center justify-center overflow-hidden rounded-lg border bg-[#ebe0ce]/75 p-3 shadow-inner transition ${
                photoDragOver
                  ? 'border-[#b97e38] ring-2 ring-[#d49d56]/60'
                  : 'border-[#a58764]/25'
              }`}
              title="点击翻面阅读手写回忆，或拖入本地照片直接替换"
            >
              <div
                className="max-h-full max-w-full rounded-[2px] p-1.5 shadow-lg transition-transform duration-500 group-hover:scale-[1.02]"
                style={{ backgroundColor: FRAME_STYLES[exhibit.frameStyle].swatch }}
              >
                <div className="bg-[#f8f3ea] p-1.5">
                  <img
                    src={exhibit.imageUrl}
                    alt={exhibit.title}
                    className="max-h-40 max-w-full object-contain"
                  />
                </div>
              </div>

              {/* 快捷更换照片按钮（不触发翻面） */}
              <button
                type="button"
                disabled={replacingPhoto}
                onClick={(e) => {
                  e.stopPropagation()
                  photoInputRef.current?.click()
                }}
                className="absolute bottom-2 left-2.5 flex items-center gap-1 rounded-full bg-[#2b2017]/82 px-2.5 py-1 text-[10px] font-medium tracking-wide text-[#ffebc9] shadow backdrop-blur-sm transition hover:bg-[#b58142] hover:text-white"
                title="替换此相框的照片（自动按原比例自适应相框与卡纸）"
              >
                <ImagePlus className="h-3 w-3" />
                <span>{replacingPhoto ? '替换中…' : '更换照片'}</span>
              </button>

              <span className="absolute bottom-2 right-2.5 rounded-full bg-[#2b2017]/75 px-2.5 py-1 text-[10px] tracking-wider text-[#f8efe1] opacity-80 backdrop-blur-sm transition group-hover:opacity-100">
                点击翻面 ↻
              </span>

              {photoDragOver && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#241b13]/78 text-xs font-medium text-[#ffebc9] backdrop-blur-sm">
                  松开直接替换此相框照片
                </div>
              )}
            </div>

            {/* 作品题名、时间地点与装裱工艺说明 */}
            <div className="space-y-1.5">
              <h3 className="font-serif text-lg font-semibold tracking-[0.08em] text-[#241a12]">
                {exhibit.title}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#6d543c]">
                <span>{exhibit.date || '某年某日'}</span>
                {exhibit.location && (
                  <>
                    <span>·</span>
                    <span>{exhibit.location}</span>
                  </>
                )}
              </div>
              <div className="text-[10px] tracking-wide text-[#8c7155]">
                {FRAME_STYLES[exhibit.frameStyle].label} · {Math.round(dims.outerW * 100)}×
                {Math.round(dims.outerH * 100)} cm · {WALL_SURFACES[exhibit.wallId].label}
              </div>
            </div>

            {/* 单幅照片专属回忆音频条 */}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#9d7e5a]/25 bg-[#eadfcb]/65 px-3 py-2 text-[11px]">
              {exhibit.audioUrl ? (
                <>
                  <button
                    type="button"
                    onClick={handleToggleManualAudio}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-[#3a2a1c]"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#b58142] text-[#fdf7ed]">
                      {isAudioActive ? (
                        <Pause className="h-3 w-3" />
                      ) : (
                        <Play className="h-3 w-3 translate-x-[0.5px]" />
                      )}
                    </span>
                    <span className="truncate font-medium">
                      {exhibit.audioName || '记忆语音片段'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="text-[10px] text-[#7a5d40] hover:text-[#2f2014]"
                    title="更换音频"
                  >
                    更换
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeExhibitAudio(exhibit.id)}
                    className="text-[#8e5345] hover:text-red-700"
                    title="移除音频"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="flex w-full items-center justify-between text-[#6b5239] transition hover:text-[#2b1d11]"
                >
                  <span className="flex items-center gap-1.5">
                    <Music className="h-3.5 w-3.5 text-[#a9763c]" />
                    为这幅记忆绑定语音或音乐
                  </span>
                  <Upload className="h-3.5 w-3.5 opacity-75" />
                </button>
              )}
            </div>

            {/* 翻面主按钮 */}
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#30241a] py-2.5 text-xs font-medium tracking-[0.14em] text-[#f8efe1] shadow-md transition hover:bg-[#3f2f22]"
            >
              <RotateCw className="h-3.5 w-3.5 text-[#e9be7a]" />
              翻面阅读手写体回忆长文
            </button>
          </div>

          {/* ==================== 背面：复古明信片手写体回忆长文 ==================== */}
          <div className="postcard-face postcard-back vintage-paper flex flex-col overflow-hidden rounded-2xl p-5 text-[#2e2218]">
            {/* 背面邮票与邮戳区 */}
            <div className="flex items-start justify-between border-b border-[#8e6f4c]/25 pb-3">
              <div>
                <div className="text-[9px] font-semibold tracking-[0.28em] text-[#846747]">
                  POSTCARD · MEMORY NOTE
                </div>
                <h4 className="mt-1 font-serif text-base font-semibold tracking-wider text-[#261c14]">
                  {exhibit.title}
                </h4>
              </div>

              {/* 复古带齿邮票视觉 */}
              <div className="flex items-center gap-2">
                <div className="stamp-border p-1">
                  <div className="flex h-12 w-10 flex-col items-center justify-center border border-[#96734e]/45 bg-[#f7f0e2] text-center">
                    <span className="font-serif text-[10px] font-semibold text-[#7b5532]">拾光</span>
                    <span className="mt-0.5 font-mono text-[7px] text-[#9b7b56]">AIR MAIL</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 手写体长文信笺（贴合复古横线行距） */}
            <div className="postcard-ruled-lines handwriting-font my-3 flex-1 overflow-y-auto pr-1 text-[15px] tracking-[0.04em] text-[#3a2b1e]">
              {exhibit.story?.trim() ? (
                <p className="whitespace-pre-wrap">{exhibit.story}</p>
              ) : (
                <p className="italic text-[#886d52]">
                  这一刻的画面尚未落笔文字。可点击下方「编辑画作」，写下属于这幅照片的漫长回忆……
                </p>
              )}
            </div>

            {/* 落款与翻转回正面 */}
            <div className="border-t border-[#8e6f4c]/20 pt-2.5">
              <div className="handwriting-font mb-2.5 text-right text-xs text-[#6f553c]">
                —— 记于 {exhibit.location || '拾光记忆馆'} · {exhibit.date || '某日午后'}
              </div>
              <button
                type="button"
                onClick={() => setFlipped(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#7c5f41]/35 bg-[#ece1ce] py-2 text-xs font-medium tracking-[0.12em] text-[#35261a] transition hover:bg-[#e3d4bc]"
              >
                <RotateCw className="h-3.5 w-3.5 -scale-x-100" />
                翻转回明信片正面
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 明信片下方：自动导览巡展 + 上一幅 / 下一幅 + 编辑切换控制栏 */}
      <div className="gallery-glass overflow-hidden rounded-2xl p-2.5 text-cream-100">
        {/* 自动巡展倒计时柔光进度条 */}
        {tourActive && orderedExhibits.length > 1 && (
          <div className="mb-2 h-[2px] w-full overflow-hidden rounded-full bg-cream-200/15">
            <div
              key={`${exhibit.id}-progress`}
              className="animate-tour-progress h-full bg-gradient-to-r from-[#d29a54] to-[#ffdfb0]"
            />
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepTourExhibit(-1)}
            disabled={orderedExhibits.length <= 1}
            className="flex items-center gap-1 rounded-xl border border-cream-200/12 bg-white/5 px-3 py-2 text-xs text-cream-100 transition hover:border-amberwarm/45 hover:bg-white/10 disabled:opacity-35"
            title="上一幅画作 (左方向键)"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            上一幅
          </button>

          <button
            type="button"
            onClick={toggleAutoTour}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium tracking-wider transition ${
              tourActive
                ? 'border border-amberwarm/55 bg-amberwarm/25 text-[#ffebc9]'
                : 'border border-cream-200/15 bg-white/5 text-cream-100 hover:border-amberwarm/45 hover:bg-white/10'
            }`}
          >
            {tourActive ? (
              <>
                <Pause className="h-3.5 w-3.5 text-amberwarm" />
                暂停巡展
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-amberwarm" />
                自动导览巡展
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => stepTourExhibit(1)}
            disabled={orderedExhibits.length <= 1}
            className="flex items-center gap-1 rounded-xl border border-cream-200/12 bg-white/5 px-3 py-2 text-xs text-cream-100 transition hover:border-amberwarm/45 hover:bg-white/10 disabled:opacity-35"
            title="下一幅画作 (右方向键)"
          >
            下一幅
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-cream-200/10 pt-2 text-[11px]">
          <button
            type="button"
            onClick={() => selectExhibitForEdit(exhibit.id)}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-cream-200/80 transition hover:bg-white/10 hover:text-amberwarm"
          >
            <SlidersHorizontal className="h-3 w-3" />
            编辑位置 / 换框 / 缩放
          </button>
          <button
            type="button"
            onClick={exitFocusMode}
            className="rounded-lg px-2 py-1 text-cream-200/65 transition hover:bg-white/10 hover:text-cream-50"
          >
            退出观展 (ESC)
          </button>
        </div>
      </div>
    </aside>
  )
}

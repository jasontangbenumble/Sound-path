import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Calendar,
  Check,
  Edit3,
  Eye,
  ImagePlus,
  MapPin,
  Move,
  Music,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  FRAME_SIZE_PRESETS,
  FRAME_STYLES,
  computeFrameDimensions,
  type FrameSizePreset,
  type FrameStyle,
} from '../exhibits/types'
import { WALL_SURFACES } from '../exhibits/wallSurfaces'
import { useExhibitStore } from '../store/useExhibitStore'

const STYLE_LIST = Object.values(FRAME_STYLES)
const SIZE_LIST = Object.values(FRAME_SIZE_PRESETS)

/**
 * 已挂画作细部编辑抽屉（支持默认预置画框与新挂画框）
 * - 点击或拖拽本地图片直接「更换照片」（≤1024px 压缩 + 按新宽高比自动重算相框/卡纸/玻璃尺寸 + IndexedDB 持久化）
 * - 修改标题、拍摄日期、地点、背面回忆日记（实时刷新 3D 展品铭牌）
 * - 实时切换 4 种 PBR 画框材质、4 档物理画幅、精细缩放倍率、墙面拖动微调位置、绑定语音/音乐或删除
 */
export function ExhibitInspector() {
  const exhibits = useExhibitStore((s) => s.exhibits)
  const selectedId = useExhibitStore((s) => s.selectedId)
  const curateMode = useExhibitStore((s) => s.curateMode)
  const selectExhibit = useExhibitStore((s) => s.selectExhibit)
  const startDraggingExhibit = useExhibitStore((s) => s.startDraggingExhibit)
  const updateExhibit = useExhibitStore((s) => s.updateExhibit)
  const replaceExhibitPhoto = useExhibitStore((s) => s.replaceExhibitPhoto)
  const attachExhibitAudio = useExhibitStore((s) => s.attachExhibitAudio)
  const removeExhibitAudio = useExhibitStore((s) => s.removeExhibitAudio)
  const deleteExhibit = useExhibitStore((s) => s.deleteExhibit)
  const focusExhibit = useExhibitStore((s) => s.focusExhibit)
  const showToast = useExhibitStore((s) => s.showToast)

  const photoInputRef = useRef<HTMLInputElement>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)

  const exhibit = useMemo(
    () => (selectedId ? exhibits.find((e) => e.id === selectedId) ?? null : null),
    [exhibits, selectedId]
  )

  const [editingStory, setEditingStory] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [replacingPhoto, setReplacingPhoto] = useState(false)
  const [photoDragOver, setPhotoDragOver] = useState(false)

  const [titleDraft, setTitleDraft] = useState('')
  const [dateDraft, setDateDraft] = useState('')
  const [locationDraft, setLocationDraft] = useState('')
  const [storyDraft, setStoryDraft] = useState('')

  const { id, title, date, location, story } = exhibit ?? {}
  useEffect(() => {
    if (!id) return
    setTitleDraft(title ?? '')
    setDateDraft(date ?? '')
    setLocationDraft(location ?? '')
    setStoryDraft(story ?? '')
    setEditingStory(false)
    setConfirmDelete(false)
  }, [id, title, date, location, story])

  if (!exhibit || curateMode !== 'idle') return null

  const dims = computeFrameDimensions(exhibit.sizePreset, exhibit.aspectRatio, exhibit.scale)

  const handleReplacePhotoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('请选择 JPG、PNG 或 WebP 格式的图片文件')
      return
    }
    setReplacingPhoto(true)
    try {
      await replaceExhibitPhoto(exhibit.id, file)
    } catch {
      showToast('照片解析失败，请换一张图片重试')
    } finally {
      setReplacingPhoto(false)
    }
  }

  const handleSaveText = async () => {
    await updateExhibit(exhibit.id, {
      title: titleDraft.trim() || '未命名拾光',
      date: dateDraft.trim(),
      location: locationDraft.trim(),
      story: storyDraft.trim(),
    })
    setEditingStory(false)
  }

  const handleCloseUpInspect = () => {
    focusExhibit(exhibit.id, false)
  }

  return (
    <aside className="pointer-events-auto gallery-glass fixed bottom-20 right-5 top-20 z-30 flex w-[340px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-3xl text-cream-100 sm:bottom-24 sm:right-7 sm:top-24">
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

      {/* 头部预览图：支持直接拖拽图片或点击按钮「更换照片」 */}
      <div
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
        className={`relative h-40 w-full shrink-0 overflow-hidden bg-black/40 transition ${
          photoDragOver ? 'ring-2 ring-inset ring-amberwarm' : ''
        }`}
      >
        <img
          src={exhibit.imageUrl}
          alt={exhibit.title}
          className="h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1c1611] via-[#1c1611]/35 to-black/25" />

        {/* 左上角核心操作：更换照片按钮 */}
        <button
          type="button"
          disabled={replacingPhoto}
          onClick={() => photoInputRef.current?.click()}
          className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-amberwarm/55 bg-[#1e1711]/82 px-3 py-1.5 text-[11px] font-medium text-[#ffebc9] shadow-lg backdrop-blur-md transition hover:bg-amberwarm hover:text-[#23180f] disabled:opacity-60"
          title="选择本地 JPG/PNG/WebP 或直接拖入图片到此处替换相框照片"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>{replacingPhoto ? '压缩替换中…' : '更换照片'}</span>
        </button>

        <button
          type="button"
          onClick={() => selectExhibit(null)}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-cream-100/85 backdrop-blur-md transition hover:bg-black/70"
          aria-label="关闭展品详情"
        >
          <X className="h-4 w-4" />
        </button>

        {photoDragOver && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#1e1711]/75 text-xs font-medium text-[#ffebc9] backdrop-blur-sm">
            松开立即替换此画框照片（自动适配真实比例）
          </div>
        )}

        <div className="absolute bottom-3 left-4 right-4">
          <div className="flex items-center gap-1.5 text-[10px] tracking-widest text-amberwarm/90">
            <span>{WALL_SURFACES[exhibit.wallId].label}</span>
            <span>·</span>
            <span className="font-mono">
              {Math.round(dims.outerW * 100)}×{Math.round(dims.outerH * 100)} cm
            </span>
            <span>·</span>
            <span className="font-mono opacity-80">
              {exhibit.naturalWidth}×{exhibit.naturalHeight}
            </span>
          </div>
          <h3 className="mt-0.5 truncate font-serif text-base font-medium tracking-wider text-cream-50">
            {exhibit.title}
          </h3>
        </div>
      </div>

      {/* 可滚动内容区 */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {/* 快捷动作条：明信片聚焦细赏 & 墙面拖动微调 */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCloseUpInspect}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-amberwarm/35 bg-amberwarm/15 py-2 font-medium text-[#ffebc9] transition hover:bg-amberwarm/25"
          >
            <Eye className="h-3.5 w-3.5" />
            明信片聚焦细赏
          </button>
          <button
            type="button"
            onClick={() => startDraggingExhibit(exhibit.id)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-cream-200/18 bg-white/5 py-2 font-medium text-cream-100 transition hover:border-amberwarm/45 hover:bg-white/10"
          >
            <Move className="h-3.5 w-3.5 text-amberwarm" />
            墙面拖动微调
          </button>
        </div>

        {/* 回忆日记与展签文本编辑 */}
        <div className="rounded-2xl border border-cream-200/10 bg-black/25 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-serif text-[12px] tracking-wider text-amberwarm/90">
              回忆日记与展签
            </span>
            {!editingStory ? (
              <button
                type="button"
                onClick={() => setEditingStory(true)}
                className="flex items-center gap-1 text-[11px] text-cream-200/65 transition hover:text-amberwarm"
              >
                <Edit3 className="h-3 w-3" />
                编辑文本
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSaveText()}
                className="flex items-center gap-1 rounded-full bg-amberwarm/25 px-2.5 py-0.5 text-[11px] text-[#ffebc9]"
              >
                <Check className="h-3 w-3" />
                保存
              </button>
            )}
          </div>

          {!editingStory ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-cream-200/70">
                {exhibit.date && (
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-amberwarm/75" />
                    {exhibit.date}
                  </span>
                )}
                {exhibit.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-amberwarm/75" />
                    {exhibit.location}
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-cream-100/85">
                {exhibit.story || '尚未记录文字回忆，点击右上角「编辑文本」补充此刻故事。'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="作品标题"
                className="w-full rounded-lg border border-cream-200/15 bg-black/35 px-2.5 py-1.5 text-xs text-cream-50 focus:border-amberwarm/60 focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={dateDraft}
                  onChange={(e) => setDateDraft(e.target.value)}
                  placeholder="日期"
                  className="w-full rounded-lg border border-cream-200/15 bg-black/35 px-2.5 py-1.5 text-xs text-cream-50 focus:border-amberwarm/60 focus:outline-none"
                />
                <input
                  type="text"
                  value={locationDraft}
                  onChange={(e) => setLocationDraft(e.target.value)}
                  placeholder="地点"
                  className="w-full rounded-lg border border-cream-200/15 bg-black/35 px-2.5 py-1.5 text-xs text-cream-50 focus:border-amberwarm/60 focus:outline-none"
                />
              </div>
              <textarea
                rows={3}
                value={storyDraft}
                onChange={(e) => setStoryDraft(e.target.value)}
                placeholder="背后的回忆日记…"
                className="w-full resize-none rounded-lg border border-cream-200/15 bg-black/35 px-2.5 py-1.5 text-xs leading-relaxed text-cream-50 focus:border-amberwarm/60 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* 实时更换 4 种 PBR 画框材质 */}
        <div>
          <span className="mb-2 block text-[11px] text-cream-200/70">实时更换画框材质</span>
          <div className="grid grid-cols-4 gap-1.5">
            {STYLE_LIST.map((st) => {
              const active = exhibit.frameStyle === st.id
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => void updateExhibit(exhibit.id, { frameStyle: st.id as FrameStyle })}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[10px] transition ${
                    active
                      ? 'border-amberwarm/75 bg-amberwarm/20 text-[#ffebc9]'
                      : 'border-cream-200/12 bg-black/20 text-cream-200/70 hover:border-cream-200/30'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-white/25"
                    style={{ background: `linear-gradient(135deg, ${st.accent}, ${st.swatch})` }}
                  />
                  <span>{st.label.replace('深色', '').replace('极简', '').replace('原木', '')}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 实时切换物理画幅档位与微调缩放 */}
        <div className="space-y-3 rounded-2xl border border-cream-200/10 bg-black/20 p-3">
          <div>
            <span className="mb-1.5 block text-[11px] text-cream-200/70">画幅档位</span>
            <div className="grid grid-cols-4 gap-1.5">
              {SIZE_LIST.map((sz) => {
                const active = exhibit.sizePreset === sz.id
                return (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() =>
                      void updateExhibit(exhibit.id, {
                        sizePreset: sz.id as FrameSizePreset,
                        scale: 1.0,
                      })
                    }
                    className={`rounded-lg border py-1.5 text-[11px] transition ${
                      active
                        ? 'border-amberwarm/75 bg-amberwarm/20 text-[#ffebc9]'
                        : 'border-cream-200/12 bg-black/20 text-cream-200/70 hover:border-cream-200/30'
                    }`}
                  >
                    {sz.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] text-cream-200/75">
              <span>整体缩放倍率</span>
              <span className="font-mono text-amberwarm">
                {Math.round(exhibit.scale * 100)}%（{Math.round(dims.outerW * 100)}×
                {Math.round(dims.outerH * 100)} cm）
              </span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.45}
              step={0.02}
              value={exhibit.scale}
              onChange={(e) => void updateExhibit(exhibit.id, { scale: Number(e.target.value) })}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-cream-200/20 accent-[#e9b872]"
            />
          </div>
        </div>

        {/* 单幅画作专属语音/音乐绑定 */}
        <div className="rounded-2xl border border-cream-200/10 bg-black/25 p-3">
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f && f.type.startsWith('audio/')) {
                void attachExhibitAudio(exhibit.id, f, f.name)
              }
              e.target.value = ''
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-cream-200/80">
              <Music className="h-3.5 w-3.5 shrink-0 text-amberwarm" />
              <span className="truncate">
                {exhibit.audioName ? exhibit.audioName : '未绑定语音或音乐片段'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="flex items-center gap-1 rounded-lg border border-amberwarm/35 bg-amberwarm/15 px-2 py-1 text-[10px] text-[#ffebc9] hover:bg-amberwarm/25"
              >
                <Upload className="h-3 w-3" />
                {exhibit.audioUrl ? '更换' : '绑定音频'}
              </button>
              {exhibit.audioUrl && (
                <button
                  type="button"
                  onClick={() => void removeExhibitAudio(exhibit.id)}
                  className="rounded-lg p-1 text-red-300/80 hover:bg-red-950/40 hover:text-red-200"
                  title="解绑音频"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <p className="text-[10px] leading-relaxed text-cream-200/45">
          提示：点击左上角「更换照片」或直接将本地图片拖到上方预览图，即可自动按新图长宽比无变形更新画框、白色卡纸和玻璃尺寸，刷新后持久保留。
        </p>
      </div>

      {/* 底部删除区域 */}
      <div className="border-t border-cream-200/10 p-3.5">
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/20 bg-red-950/25 py-2 text-xs text-red-200/85 transition hover:border-red-400/45 hover:bg-red-950/45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            撤下并删除此画作
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="flex-1 rounded-xl border border-cream-200/15 py-2 text-xs text-cream-200/80 hover:bg-white/10"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void deleteExhibit(exhibit.id)}
              className="flex-1 rounded-xl bg-red-500/80 py-2 text-xs font-medium text-white hover:bg-red-500"
            >
              确认从两个展厅删除
            </button>
          </div>
        )}
      </div>
    </aside>
  )
}

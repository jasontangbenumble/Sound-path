import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ImagePlus, Music, Sparkles, Trash2, Upload, X } from 'lucide-react'
import {
  FRAME_SIZE_PRESETS,
  FRAME_STYLES,
  computeFrameDimensions,
  type FrameSizePreset,
  type FrameStyle,
} from '../exhibits/types'
import { processUploadedPhoto, type ProcessedPhotoResult } from '../exhibits/imageProcessor'
import { useExhibitStore } from '../store/useExhibitStore'

const STYLE_LIST = Object.values(FRAME_STYLES)
const SIZE_LIST = Object.values(FRAME_SIZE_PRESETS)

const QUICK_SAMPLES = [
  {
    label: '京都窗影',
    title: '午后茶室的窗格叶影',
    location: '京都 · 南禅寺',
    story: '三点钟的午后光线斜斜落进廊下，木窗格与庭院枫叶在白墙上慢慢移动。',
    url: '/gallery-assets/samples/afternoon_shadow_study.jpg',
  },
  {
    label: '镰仓海面',
    title: '七里滨的金色波光',
    location: '镰仓 · 湘南海岸',
    story: '微咸的海风吹过堤岸，夕阳把整片海平线染成了温柔的蜂蜜色。',
    url: '/gallery-assets/samples/kamakura_sea.jpg',
  },
  {
    label: '薄雾山卷',
    title: '苍山余晖全景',
    location: '大理 · 洱海西岸',
    story: '雨后云散，远山层叠入雾，整个傍晚安静得像一张老胶片。',
    url: '/gallery-assets/samples/misty_dusk_panorama.jpg',
  },
] as const

/**
 * 策展上传与装裱配置弹窗
 * 支持拖拽或选择本地照片、填写回忆日记、挑选 4 种 PBR 画框材质与 4 档真实物理尺寸，
 * 提交后立即进入 3D 墙面 Raycaster 激光水平仪挂画模式。
 */
export function CuratorModal() {
  const uploadModalOpen = useExhibitStore((s) => s.uploadModalOpen)
  return uploadModalOpen ? <CuratorForm /> : null
}

function CuratorForm() {
  const droppedFile = useExhibitStore((s) => s.droppedFile)
  const closeUploadModal = useExhibitStore((s) => s.closeUploadModal)
  const startPlacement = useExhibitStore((s) => s.startPlacement)
  const addPhotos = useExhibitStore((s) => s.addPhotos)
  const showToast = useExhibitStore((s) => s.showToast)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const task = useRef({ token: 0, url: null as string | null })
  const [processing, setProcessing] = useState(false)
  const [batchSize, setBatchSize] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [photo, setPhoto] = useState<ProcessedPhotoResult | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [dragActive, setDragActive] = useState(false)

  const [title, setTitle] = useState('')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10).replace(/-/g, '.'))
  const [location, setLocation] = useState('')
  const [story, setStory] = useState('')
  const [frameStyle, setFrameStyle] = useState<FrameStyle>('oak')
  const [sizePreset, setSizePreset] = useState<FrameSizePreset>('medium')

  const handleFile = useCallback(async (source: File | (typeof QUICK_SAMPLES)[number]) => {
    const sample = 'url' in source ? source : null
    if (!sample && 'type' in source && source.type && !source.type.startsWith('image/')) {
      setErrorMsg('请选择 JPG、PNG 或 WebP 格式的照片文件')
      return
    }
    const token = ++task.current.token
    setErrorMsg(null)
    setProcessing(true)
    try {
      const file = 'url' in source ? await (await fetch(source.url)).blob() : source
      const res = await processUploadedPhoto(file)
      if (token !== task.current.token) {
        URL.revokeObjectURL(res.previewUrl)
        return
      }
      if (task.current.url) URL.revokeObjectURL(task.current.url)
      task.current.url = res.previewUrl
      setPhoto(res)
      if (sample) {
        setTitle(sample.title)
        setLocation(sample.location)
        setStory(sample.story)
        setSizePreset(res.aspectRatio >= 1.85 ? 'panorama' : 'medium')
      } else if ('name' in source) {
        const name = source.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
        setTitle((value) => value.trim() || name.slice(0, 28))
        if (res.aspectRatio >= 1.85) setSizePreset('panorama')
      }
    } catch {
      if (token === task.current.token) setErrorMsg('照片读取失败，请尝试换一张图片')
    } finally {
      if (token === task.current.token) setProcessing(false)
    }
  }, [])

  const handleFiles = async (files: File[]) => {
    if (processing || !files.length) return
    if (files.length === 1) return handleFile(files[0])
    const token = ++task.current.token
    setErrorMsg(null)
    setBatchSize(files.length)
    setProcessing(true)
    try {
      const { added, failed } = await addPhotos(files)
      if (token !== task.current.token) return
      if (added.length) {
        showToast(`已自动布展 ${added.length} 张照片${failed ? `，另有 ${failed} 张未保存` : ''}`)
        closeUploadModal()
      } else {
        setErrorMsg('照片未能保存，请检查格式、浏览器存储空间和墙面余量')
      }
    } catch {
      if (token === task.current.token) setErrorMsg('无法访问展厅照片库，请检查浏览器存储设置')
    } finally {
      if (token === task.current.token) {
        setBatchSize(0)
        setProcessing(false)
      }
    }
  }

  useEffect(() => {
    const pending = task.current
    if (droppedFile) void handleFile(droppedFile)
    return () => {
      pending.token++
      if (pending.url) URL.revokeObjectURL(pending.url)
      pending.url = null
    }
  }, [droppedFile, handleFile])

  const previewDims = useMemo(() => {
    const ar = photo?.aspectRatio ?? 1.333
    return computeFrameDimensions(sizePreset, ar, 1.0)
  }, [photo?.aspectRatio, sizePreset])

  const handleEnterPlacement = () => {
    if (!photo) {
      setErrorMsg('请先上传或拖入一张本地照片')
      return
    }
    const draft = {
      blob: photo.blob,
      previewUrl: photo.previewUrl,
      thumbUrl: photo.thumbUrl,
      naturalWidth: photo.naturalWidth,
      naturalHeight: photo.naturalHeight,
      aspectRatio: photo.aspectRatio,
      title: title.trim() || '未命名拾光',
      date: date.trim() || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      location: location.trim(),
      story: story.trim(),
      frameStyle,
      sizePreset,
      scale: 1.0,
      audioBlob: audioFile ?? undefined,
      audioName: audioFile?.name,
    }
    // 将 previewUrl 所有权移交 store，关闭前清空本地引用避免被 revoke
    task.current.url = null
    startPlacement(draft)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div className="gallery-glass relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl text-cream-100">
        {/* 顶栏 */}
        <div className="flex items-center justify-between border-b border-cream-200/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-amberwarm" />
            <h2 className="font-serif text-base tracking-[0.14em] text-cream-50">
              策展装裱 · 上传记忆画作
            </h2>
          </div>
          <button
            type="button"
            onClick={closeUploadModal}
            disabled={batchSize > 0}
            className="flex h-8 w-8 items-center justify-center rounded-full text-cream-200/70 transition hover:bg-white/10 hover:text-cream-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 主体左右分栏 */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* 左列：照片上传与实时装裱比例预览 */}
          <div className="flex flex-col gap-4 md:col-span-5">
            <div
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setDragActive(true)
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setDragActive(false)
                void handleFiles(Array.from(e.dataTransfer.files))
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`group relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed p-4 transition-all ${
                dragActive
                  ? 'border-amberwarm bg-amberwarm/15'
                  : 'border-cream-200/25 bg-black/25 hover:border-amberwarm/60 hover:bg-black/35'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                disabled={processing}
                accept="image/jpeg,image/png,image/webp,image/heic,image/*"
                className="hidden"
                onChange={(e) => {
                  void handleFiles(Array.from(e.target.files ?? []))
                  e.target.value = ''
                }}
              />

              {batchSize ? (
                <p className="text-sm text-cream-50" role="status">正在压缩并布展 {batchSize} 张照片…</p>
              ) : photo ? (
                <div className="flex flex-col items-center">
                  {/* 迷你装裱预览框 */}
                  <div
                    className="rounded-[2px] p-2 shadow-2xl transition-all"
                    style={{
                      backgroundColor: FRAME_STYLES[frameStyle].swatch,
                      boxShadow: '0 14px 32px rgba(0,0,0,0.55)',
                    }}
                  >
                    <div className="bg-[#f6f1e8] p-2.5 shadow-inner">
                      <img
                        src={photo.previewUrl}
                        alt="预览"
                        className="max-h-40 max-w-full object-contain"
                      />
                    </div>
                  </div>
                  <span className="mt-3 text-[11px] text-cream-200/70">
                    点击或拖入新照片替换 · {photo.naturalWidth} × {photo.naturalHeight}px
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amberwarm/15 text-amberwarm transition group-hover:scale-105">
                    {processing ? (
                      <Upload className="h-5 w-5 animate-pulse" />
                    ) : (
                      <ImagePlus className="h-5 w-5" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-cream-50">
                    {processing ? '正在压缩照片…' : '拖入或点击上传本地照片'}
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-cream-200/55">
                    单张手动挂画，多选自动布展并同步到圣诞树
                    <br />
                    JPG / PNG / WebP · 等比压缩至长边 ≤1024px
                  </p>
                </div>
              )}
            </div>

            {/* 快速试用馆藏示范胶片（方便首次体验挂画与激光对齐） */}
            <div className="rounded-2xl border border-cream-200/10 bg-black/20 p-3 text-xs">
              <div className="mb-2 flex items-center justify-between text-[11px] text-cream-200/65">
                <span>或一键选用示范胶片试挂</span>
                <span className="font-mono text-amberwarm">
                  {Math.round(previewDims.outerW * 100)} × {Math.round(previewDims.outerH * 100)} cm
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_SAMPLES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    disabled={processing}
                    onClick={() => void handleFile(s)}
                    className="rounded-lg border border-cream-200/15 bg-white/5 px-2 py-1.5 text-[11px] text-cream-100/85 transition hover:border-amberwarm/55 hover:bg-amberwarm/15 hover:text-[#ffebc9]"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 text-[10px] text-cream-200/45">
                5 层结构：1.5cm 挂件缝 · 倒角框 · 厚卡纸 · 哑光相纸 · 防眩玻璃
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-xl border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                {errorMsg}
              </p>
            )}
          </div>

          {/* 右列：回忆信息与画框样式/尺寸配置 */}
          <div className="flex flex-col gap-4 md:col-span-7">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs text-cream-200/75">作品标题</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：镰仓午后的海平线"
                  className="w-full rounded-xl border border-cream-200/15 bg-black/30 px-3.5 py-2 text-sm text-cream-50 placeholder:text-cream-200/35 focus:border-amberwarm/60 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-cream-200/75">拍摄日期</span>
                <input
                  type="text"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  placeholder="2025.05.12"
                  className="w-full rounded-xl border border-cream-200/15 bg-black/30 px-3.5 py-2 text-sm text-cream-50 placeholder:text-cream-200/35 focus:border-amberwarm/60 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-cream-200/75">地点</span>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="京都 · 鸭川畔"
                  className="w-full rounded-xl border border-cream-200/15 bg-black/30 px-3.5 py-2 text-sm text-cream-50 placeholder:text-cream-200/35 focus:border-amberwarm/60 focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs text-cream-200/75">背后的回忆日记</span>
                <textarea
                  rows={3}
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                  placeholder="写下按下快门那一刻的光影、气味与心情……"
                  className="w-full resize-none rounded-xl border border-cream-200/15 bg-black/30 px-3.5 py-2 text-sm leading-relaxed text-cream-50 placeholder:text-cream-200/35 focus:border-amberwarm/60 focus:outline-none"
                />
              </label>

              {/* 可选：绑定一段语音或音乐片段 */}
              <div className="sm:col-span-2">
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f && f.type.startsWith('audio/')) setAudioFile(f)
                    e.target.value = ''
                  }}
                />
                <div className="flex items-center justify-between rounded-xl border border-cream-200/12 bg-black/25 px-3.5 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2 text-cream-200/80">
                    <Music className="h-3.5 w-3.5 shrink-0 text-amberwarm" />
                    <span className="truncate">
                      {audioFile
                        ? `已绑定记忆音频：${audioFile.name}`
                        : '可选：绑定语音备忘或音乐片段（走近画作轻柔响起）'}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="rounded-lg border border-amberwarm/35 bg-amberwarm/15 px-2.5 py-1 text-[11px] text-[#ffebc9] hover:bg-amberwarm/25"
                    >
                      {audioFile ? '更换' : '选择音频'}
                    </button>
                    {audioFile && (
                      <button
                        type="button"
                        onClick={() => setAudioFile(null)}
                        className="text-red-300/80 hover:text-red-200"
                        title="清除绑定音频"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 种 PBR 画框材质选择 */}
            <div>
              <span className="mb-2 block text-xs text-cream-200/75">画框材质（4 种真实 PBR）</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STYLE_LIST.map((st) => {
                  const active = frameStyle === st.id
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFrameStyle(st.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs transition ${
                        active
                          ? 'border-amberwarm/70 bg-amberwarm/15 text-[#ffebc9]'
                          : 'border-cream-200/12 bg-black/20 text-cream-200/75 hover:border-cream-200/30'
                      }`}
                    >
                      <span
                        className="relative flex h-6 w-6 items-center justify-center rounded-full border border-white/25 shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${st.accent}, ${st.swatch})`,
                        }}
                      >
                        {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                      </span>
                      <span>{st.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 4 档真实物理尺寸 */}
            <div>
              <span className="mb-2 block text-xs text-cream-200/75">物理画幅尺寸</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SIZE_LIST.map((sz) => {
                  const active = sizePreset === sz.id
                  return (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setSizePreset(sz.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition ${
                        active
                          ? 'border-amberwarm/70 bg-amberwarm/15 text-[#ffebc9]'
                          : 'border-cream-200/12 bg-black/20 text-cream-200/75 hover:border-cream-200/30'
                      }`}
                    >
                      <div className="text-xs font-medium">{sz.label}</div>
                      <div className="mt-0.5 text-[10px] opacity-65">{sz.subtitle.split('·')[1]}</div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 底栏按钮 */}
        <div className="flex items-center justify-end gap-3 border-t border-cream-200/10 px-6 py-4">
          <button
            type="button"
            onClick={closeUploadModal}
            disabled={batchSize > 0}
            className="rounded-full border border-cream-200/15 px-4 py-2 text-xs text-cream-200/80 transition hover:bg-white/10"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!photo || processing}
            onClick={handleEnterPlacement}
            className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#d49d56] to-[#e9be7a] px-5 py-2 text-xs font-semibold tracking-wider text-[#23180f] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5" />
            前往墙面自由选位挂画
          </button>
        </div>
      </div>
    </div>
  )
}

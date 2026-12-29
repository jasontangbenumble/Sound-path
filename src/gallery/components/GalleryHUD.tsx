import { useState } from 'react'
import {
  Archive,
  ArrowLeft,
  CloudRain,
  Compass,
  Eye,
  Footprints,
  Lightbulb,
  Moon,
  Music,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useGalleryStore, type LightingMood, type SoundscapeMode } from '../store/useGalleryStore'
import { useExhibitStore } from '../store/useExhibitStore'
import { VIEWPOINTS } from '../scene/constants'
import { soundPathAudioBridge } from '../audio/soundPathBridge'
import { BackupModal } from './BackupModal'

const WALK_VIEWPOINTS = [
  VIEWPOINTS.entrance,
  VIEWPOINTS.windowLight,
  VIEWPOINTS.centralWall,
  VIEWPOINTS.northGallery,
]

const MOOD_OPTIONS: Array<{
  id: LightingMood
  label: string
  hint: string
  icon: typeof Sun
}> = [
  { id: 'afternoon', label: '午后暖阳', hint: '16:30 金色斜阳', icon: Sun },
  { id: 'rainy', label: '阴雨午后', hint: '窗外细雨 · 室内暖灯', icon: CloudRain },
  { id: 'night', label: '静谧夜晚', hint: '深蓝夜空 · 美术馆夜场', icon: Moon },
]

const SOUND_MODE_OPTIONS: Array<{ id: SoundscapeMode; label: string }> = [
  { id: 'auto', label: '随光影智能混音' },
  { id: 'piano', label: '舒缓钢琴氛围' },
  { id: 'rain', label: '窗外柔和细雨' },
  { id: 'breeze', label: '暖风白噪音' },
]

/**
 * 拾光记忆馆 · 美术馆沉浸式 HUD（Phase 1–3 完整版）
 * - 左下角：时间光影氛围切换器（午后暖阳 / 阴雨午后 / 静谧夜晚）+ 观展机位快捷条
 * - 右上角：策展挂画、一键巡展、视角切换、空间治愈音景控制、展厅备份与光影调校
 */
export function GalleryHUD({ onExit }: { onExit?: () => void }) {
  const cameraMode = useGalleryStore((s) => s.cameraMode)
  const activeViewpoint = useGalleryStore((s) => s.activeViewpoint)
  const toggleCameraMode = useGalleryStore((s) => s.toggleCameraMode)
  const requestViewpoint = useGalleryStore((s) => s.requestViewpoint)

  const lightingMood = useGalleryStore((s) => s.lightingMood)
  const setLightingMood = useGalleryStore((s) => s.setLightingMood)

  const soundEnabled = useGalleryStore((s) => s.soundEnabled)
  const soundMode = useGalleryStore((s) => s.soundMode)
  const soundVolume = useGalleryStore((s) => s.soundVolume)
  const activeProximityAudio = useGalleryStore((s) => s.activeProximityAudio)
  const toggleSoundEnabled = useGalleryStore((s) => s.toggleSoundEnabled)
  const setSoundEnabled = useGalleryStore((s) => s.setSoundEnabled)
  const setSoundMode = useGalleryStore((s) => s.setSoundMode)
  const setSoundVolume = useGalleryStore((s) => s.setSoundVolume)

  const sunElevation = useGalleryStore((s) => s.sunElevation)
  const sunAzimuth = useGalleryStore((s) => s.sunAzimuth)
  const spotlightsEnabled = useGalleryStore((s) => s.spotlightsEnabled)
  const coveLightEnabled = useGalleryStore((s) => s.coveLightEnabled)
  const showGodRays = useGalleryStore((s) => s.showGodRays)

  const setSunElevation = useGalleryStore((s) => s.setSunElevation)
  const setSunAzimuth = useGalleryStore((s) => s.setSunAzimuth)
  const toggleSpotlights = useGalleryStore((s) => s.toggleSpotlights)
  const toggleCoveLight = useGalleryStore((s) => s.toggleCoveLight)
  const toggleGodRays = useGalleryStore((s) => s.toggleGodRays)

  const exhibitsCount = useExhibitStore((s) => s.exhibits.length)
  const curateMode = useExhibitStore((s) => s.curateMode)
  const focusedId = useExhibitStore((s) => s.focusedId)
  const tourActive = useExhibitStore((s) => s.tourActive)
  const openUploadModal = useExhibitStore((s) => s.openUploadModal)
  const cancelCurateMode = useExhibitStore((s) => s.cancelCurateMode)
  const exitFocusMode = useExhibitStore((s) => s.exitFocusMode)
  const startAutoTourFromFirst = useExhibitStore((s) => s.startAutoTourFromFirst)
  const toggleAutoTour = useExhibitStore((s) => s.toggleAutoTour)
  const toastMessage = useExhibitStore((s) => s.toastMessage)

  const [lightPanelOpen, setLightPanelOpen] = useState(false)
  const [soundPanelOpen, setSoundPanelOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)

  const handleToggleLightPanel = () => {
    setSoundPanelOpen(false)
    setLightPanelOpen((v) => !v)
  }

  const handleToggleSoundPanel = () => {
    setLightPanelOpen(false)
    if (!soundEnabled && !soundPanelOpen && !soundPathAudioBridge.hasActiveAudio()) {
      // 仅当声途主站当前未播放环境音时自动唤醒展厅音景，避免双边音频同时冲突
      setSoundEnabled(true)
    }
    setSoundPanelOpen((v) => !v)
  }

  const handleEnableGallerySound = (nextEnabled: boolean) => {
    if (nextEnabled) {
      soundPathAudioBridge.stopSoundPathAudio()
    }
    setSoundEnabled(nextEnabled)
  }

  const spPlayingCount = soundPathAudioBridge.getPlayingNames().length

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-7">
        {/* ==================== 顶部栏 ==================== */}
        <header className="sg-museum-header flex items-start justify-between gap-4">
          {/* 左上角：返回声途主界面按钮 + 拾光记忆馆铭牌 */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="gallery-glass flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-medium tracking-wider text-cream-100 transition hover:border-amberwarm/50 hover:bg-[#2a2119]/85 hover:text-[#ffebc9]"
                title="返回声途 Sound Path 主界面"
              >
                <ArrowLeft className="h-4 w-4 text-amberwarm" />
                <span>返回声途</span>
              </button>
            )}

            <div className="sg-museum-name gallery-glass rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-block h-2 w-2 rounded-full bg-amberwarm shadow-[0_0_12px_rgba(233,184,114,0.9)]" />
                <h1 className="font-serif text-base font-medium tracking-[0.16em] text-cream-50 sm:text-lg">
                  拾光美术馆
                </h1>
                <span className="hidden rounded-full border border-amberwarm/30 bg-amberwarm/15 px-2 py-0.5 text-[10px] tracking-widest text-[#ffebc9] sm:inline-block">
                  馆藏 {exhibitsCount} 幅
                </span>
              </div>
              <p className="mt-0.5 text-[10px] tracking-[0.12em] text-cream-200/65">
                SHIGUANG MEMORY GALLERY · 声途 3D 记忆空间
              </p>
            </div>
          </div>

          {/* 右上角策展、巡展、视角、音景与备份工具栏（单行紧凑排版，绝不折行） */}
          <div className="pointer-events-auto flex flex-nowrap items-center justify-end gap-1.5 sm:gap-2">
            {/* 策展挂画 */}
            <button
              type="button"
              onClick={() => openUploadModal(null)}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#d49d56] to-[#e9be7a] px-3.5 py-2 text-xs font-semibold tracking-wider text-[#23180f] shadow-[0_8px_24px_rgba(212,157,86,0.35)] transition hover:brightness-105"
              title="上传照片并自由挂到展厅任意墙面（也可直接拖入图片到窗口）"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>策展挂画</span>
            </button>

            {/* 自动导览巡展快捷入口 */}
            <button
              type="button"
              onClick={() => (focusedId ? toggleAutoTour() : startAutoTourFromFirst())}
              className={`gallery-glass flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-medium tracking-wider transition-all duration-300 ${
                tourActive || focusedId
                  ? 'border-amberwarm/50 bg-[#c99552]/25 text-[#ffebc9]'
                  : 'text-cream-100 hover:border-cream-100/30 hover:bg-[#2a2119]/75'
              }`}
              title="开启沉浸式自动导览巡展（镜头曲线穿梭每一幅画作）"
            >
              <Play className="h-3.5 w-3.5 text-amberwarm" />
              <span>{tourActive ? '巡展中' : '导览巡展'}</span>
            </button>

            {/* 视角切换 */}
            <button
              type="button"
              onClick={() => {
                if (focusedId) exitFocusMode()
                toggleCameraMode()
              }}
              className={`gallery-glass group flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-medium tracking-wider transition-all duration-300 ${
                cameraMode === 'overview'
                  ? 'border-amberwarm/50 bg-[#c99552]/25 text-[#ffebc9]'
                  : 'text-cream-100 hover:border-cream-100/30 hover:bg-[#2a2119]/75'
              }`}
              title="快捷键 O：切换第一人称漫游 / 上帝俯瞰布展视角"
            >
              {cameraMode === 'overview' ? (
                <>
                  <Footprints className="h-3.5 w-3.5 text-amberwarm" />
                  <span>返回漫游</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-amberwarm transition-transform group-hover:scale-110" />
                  <span>俯瞰布展</span>
                </>
              )}
            </button>

            {/* 空间治愈音景按钮 */}
            <button
              type="button"
              onClick={handleToggleSoundPanel}
              className={`gallery-glass flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs transition-all duration-300 ${
                soundEnabled || spPlayingCount > 0 || soundPanelOpen
                  ? 'border-amberwarm/50 bg-[#c99552]/22 text-[#ffebc9]'
                  : 'text-cream-100/80 hover:border-cream-100/30 hover:text-cream-50'
              }`}
              title="空间治愈音景（与声途环境音自动互斥协调，不打架）"
              aria-label="空间治愈音景"
            >
              {soundEnabled || spPlayingCount > 0 ? (
                <Volume2 className="h-3.5 w-3.5 text-amberwarm" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 opacity-80" />
              )}
              <span className="hidden lg:inline">
                {soundEnabled ? '展厅音景' : spPlayingCount > 0 ? `声途音景(${spPlayingCount})` : '静音'}
              </span>
            </button>

            {/* 展厅备份/恢复 */}
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="gallery-glass flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-cream-100/85 transition hover:border-amberwarm/45 hover:text-amberwarm"
              title="导出 / 导入整个回忆展厅备份 (.zip / .json)"
              aria-label="展厅备份与恢复"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>

            {/* 细致光影调光开关 */}
            <button
              type="button"
              onClick={handleToggleLightPanel}
              className={`gallery-glass flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
                lightPanelOpen
                  ? 'border-amberwarm/50 bg-[#c99552]/25 text-amberwarm'
                  : 'text-cream-100/85 hover:border-cream-100/30 hover:text-cream-50'
              }`}
              title="光影与午后阳光细部微调"
              aria-label="光影与午后阳光细部微调"
            >
              {lightPanelOpen ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <SlidersHorizontal className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        {/* 顶部居中：策展挂画/拖动提示条 或 近场画作专属音频轻柔播放状态条 */}
        {curateMode !== 'idle' ? (
          <div className="pointer-events-auto fixed left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-amberwarm/50 bg-[#1e1711]/90 px-5 py-2 text-xs text-[#ffebc9] shadow-2xl backdrop-blur-md sm:top-24">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amberwarm" />
            <span>
              {curateMode === 'placing'
                ? '挂画模式：移动鼠标到任意展墙（含中央展墙正反面）实时激光对齐，单击确认挂画 · 拖拽可环顾'
                : '墙面拖动模式：移动鼠标微调画作位置（支持跨墙面与自动激光齐平），松开左键落位'}
            </span>
            <button
              type="button"
              onClick={cancelCurateMode}
              className="rounded-full border border-cream-200/25 px-2.5 py-0.5 text-[11px] text-cream-100 transition hover:bg-white/10"
            >
              取消 (ESC)
            </button>
          </div>
        ) : (
          activeProximityAudio && (
            <div className="pointer-events-none fixed left-1/2 top-20 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-amberwarm/40 bg-[#1e1711]/82 px-4 py-1.5 text-[11px] text-[#ffebc9] shadow-xl backdrop-blur-md sm:top-24">
              <Music className="h-3.5 w-3.5 animate-pulse text-amberwarm" />
              <span>
                近场轻柔响起：《{activeProximityAudio.title}》 · {activeProximityAudio.audioName}
              </span>
            </div>
          )
        )}

        {/* 右上可折叠：空间治愈音景控制面板 */}
        {soundPanelOpen && (
          <aside className="pointer-events-auto gallery-glass fixed right-5 top-20 z-30 w-72 rounded-2xl p-4 text-cream-100 sm:right-7 sm:top-24">
            <div className="mb-3 flex items-center justify-between border-b border-cream-200/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-amberwarm" />
                <span className="font-serif text-sm tracking-wider">空间治愈音景</span>
              </div>
              <button
                type="button"
                onClick={() => handleEnableGallerySound(!soundEnabled)}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition ${
                  soundEnabled
                    ? 'bg-amberwarm/25 text-[#ffebc9]'
                    : 'bg-white/10 text-cream-200/60 hover:text-cream-50'
                }`}
              >
                {soundEnabled ? '展厅播放中 · 静音' : '开启展厅音景'}
              </button>
            </div>

            {spPlayingCount > 0 && !soundEnabled && (
              <div className="mb-3 flex items-center justify-between rounded-xl border border-amberwarm/30 bg-amberwarm/12 px-2.5 py-2 text-[11px] text-[#ffebc9]">
                <span>正延续声途环境音（{spPlayingCount} 轨）</span>
                <button
                  type="button"
                  onClick={() => {
                    soundPathAudioBridge.stopSoundPathAudio()
                    toggleSoundEnabled()
                  }}
                  className="rounded-lg bg-black/25 px-2 py-0.5 text-[10px] hover:bg-black/45"
                >
                  切为展厅音景
                </button>
              </div>
            )}

            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-1.5">
                {SOUND_MODE_OPTIONS.map((opt) => {
                  const active = soundMode === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSoundMode(opt.id)
                        if (!soundEnabled) handleEnableGallerySound(true)
                      }}
                      className={`rounded-xl border px-2.5 py-2 text-left text-[11px] transition ${
                        active
                          ? 'border-amberwarm/65 bg-amberwarm/20 text-[#ffebc9]'
                          : 'border-cream-200/12 bg-black/20 text-cream-200/75 hover:border-cream-200/30'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-cream-200/80">
                  <span>音景音量</span>
                  <span className="font-mono text-amberwarm">
                    {Math.round(soundVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={soundVolume}
                  onChange={(e) => setSoundVolume(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-cream-200/20 accent-[#e9b872]"
                />
              </div>

              <p className="text-[10px] leading-relaxed text-cream-200/55">
                可为任意单幅照片绑定语音或音乐片段；开启音景后，走近画作或点击看画时将自动轻柔响起并温和压低环境音。
              </p>
            </div>
          </aside>
        )}

        {/* 右上可折叠：午后光影细部调光面板 */}
        {lightPanelOpen && (
          <aside className="pointer-events-auto gallery-glass fixed right-5 top-20 z-30 w-72 rounded-2xl p-4 text-cream-100 sm:right-7 sm:top-24">
            <div className="mb-3 flex items-center justify-between border-b border-cream-200/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Sun className="h-4 w-4 text-amberwarm" />
                <span className="font-serif text-sm tracking-wider">光影细部调校</span>
              </div>
              <span className="text-[10px] tracking-wider text-cream-200/50">自动本地保存</span>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="mb-1.5 flex justify-between text-cream-200/80">
                  <span>阳光仰角（午后模式）</span>
                  <span className="font-mono text-amberwarm">{sunElevation.toFixed(0)}°</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={46}
                  step={1}
                  value={sunElevation}
                  onChange={(e) => setSunElevation(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-cream-200/20 accent-[#e9b872]"
                />
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-cream-200/80">
                  <span>穿窗斜射方位</span>
                  <span className="font-mono text-amberwarm">{sunAzimuth.toFixed(0)}°</span>
                </div>
                <input
                  type="range"
                  min={-32}
                  max={36}
                  step={1}
                  value={sunAzimuth}
                  onChange={(e) => setSunAzimuth(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-cream-200/20 accent-[#e9b872]"
                />
              </div>

              <div className="space-y-2 border-t border-cream-200/10 pt-3">
                <button
                  type="button"
                  onClick={toggleSpotlights}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-cream-100/10"
                >
                  <span className="flex items-center gap-2 text-cream-100/90">
                    <Lightbulb className="h-3.5 w-3.5 text-amberwarm" />
                    轨道与画作聚光灯
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      spotlightsEnabled
                        ? 'bg-amberwarm/25 text-[#ffe6be]'
                        : 'bg-cream-100/10 text-cream-200/50'
                    }`}
                  >
                    {spotlightsEnabled ? '开启' : '关闭'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleCoveLight}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-cream-100/10"
                >
                  <span className="flex items-center gap-2 text-cream-100/90">
                    <Sparkles className="h-3.5 w-3.5 text-amberwarm" />
                    回字形暗藏灯槽
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      coveLightEnabled
                        ? 'bg-amberwarm/25 text-[#ffe6be]'
                        : 'bg-cream-100/10 text-cream-200/50'
                    }`}
                  >
                    {coveLightEnabled ? '开启' : '关闭'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleGodRays}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition hover:bg-cream-100/10"
                >
                  <span className="flex items-center gap-2 text-cream-100/90">
                    <Sun className="h-3.5 w-3.5 text-amberwarm" />
                    穿窗体积光束
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      showGodRays
                        ? 'bg-amberwarm/25 text-[#ffe6be]'
                        : 'bg-cream-100/10 text-cream-200/50'
                    }`}
                  >
                    {showGodRays ? '开启' : '关闭'}
                  </span>
                </button>
              </div>
            </div>
          </aside>
        )}

        {/* 轻提示 Toast */}
        {toastMessage && (
          <div className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amberwarm/45 bg-[#1e1711]/92 px-4 py-2 text-xs tracking-wide text-[#ffebc9] shadow-2xl backdrop-blur-md">
            ✦ {toastMessage}
          </div>
        )}

        {/* ==================== 底部栏 ==================== */}
        <footer className="flex flex-col items-start gap-2.5 lg:flex-row lg:items-end lg:justify-between">
          {/* 左下角：优雅的时间光影氛围切换器 + 观展机位胶囊 */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {/* 三重时间光影氛围切换器 */}
            <div
              className="gallery-glass flex items-center gap-1 rounded-full p-1.5"
              role="group"
              aria-label="时间光影氛围切换"
            >
              {MOOD_OPTIONS.map((m) => {
                const Icon = m.icon
                const active = lightingMood === m.id
                const activeStyle =
                  m.id === 'afternoon'
                    ? 'bg-amberwarm/28 text-[#ffebc9] shadow-[inset_0_0_0_1px_rgba(233,184,114,0.5)]'
                    : m.id === 'rainy'
                      ? 'bg-[#7f9cb5]/28 text-[#e2eef8] shadow-[inset_0_0_0_1px_rgba(165,196,222,0.5)]'
                      : 'bg-[#4d6596]/32 text-[#dce8ff] shadow-[inset_0_0_0_1px_rgba(138,168,224,0.5)]'
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setLightingMood(m.id)}
                    title={m.hint}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs tracking-wide transition-all duration-300 ${
                      active
                        ? activeStyle
                        : 'text-cream-200/72 hover:bg-cream-100/10 hover:text-cream-50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{m.label}</span>
                  </button>
                )
              })}
            </div>

            {/* 快捷观展机位 */}
            <div className="gallery-glass hidden items-center gap-1 rounded-full p-1.5 sm:flex">
              <span className="hidden items-center gap-1 pl-2 pr-1 text-[11px] text-cream-200/55 xl:flex">
                <Compass className="h-3.5 w-3.5 text-amberwarm/75" />
                机位
              </span>
              {WALK_VIEWPOINTS.map((vp) => {
                const active = activeViewpoint === vp.id && cameraMode === 'walkthrough' && !focusedId
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => {
                      if (focusedId) exitFocusMode()
                      requestViewpoint(vp.id)
                    }}
                    className={`rounded-full px-2.5 py-1.5 text-xs tracking-wide transition-all duration-300 ${
                      active
                        ? 'bg-amberwarm/25 text-[#ffebc9] shadow-[inset_0_0_0_1px_rgba(233,184,114,0.45)]'
                        : 'text-cream-200/72 hover:bg-cream-100/10 hover:text-cream-50'
                    }`}
                  >
                    {vp.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 右下角极简操作提示 */}
          <div className="pointer-events-none gallery-glass hidden rounded-full px-4 py-2 text-[11px] tracking-wider text-cream-200/72 xl:block">
            {focusedId ? (
              <span>电影聚焦观展中 · 点击明信片翻面阅读手记 · 左右键切换画作 · ESC 返回漫游</span>
            ) : cameraMode === 'walkthrough' ? (
              <span>点击任意画作聚焦细赏 · 拖入本地图片挂画 · 点击橡木地板漫步 · 按 O 切换俯瞰</span>
            ) : (
              <span>上帝俯瞰布展模式 · 支持直接俯视挂画与调整 · 双击地面降落漫游</span>
            )}
          </div>
        </footer>
      </div>

      <BackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
    </>
  )
}

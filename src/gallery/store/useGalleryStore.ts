import { create } from 'zustand'
import { SUN_CONFIG, VIEWPOINTS } from '../scene/constants'
import { getGalleryDB } from '../exhibits/exhibitStorage'
import type { LightingMood, SoundscapeMode } from '../audio/soundscapeEngine'

export type CameraMode = 'walkthrough' | 'overview'

export interface WalkCommand {
  id: number
  point: [number, number, number]
}

export interface ViewpointCommand {
  id: number
  viewpointId: string
}

export interface FocusPoseCommand {
  id: number
  camPos: [number, number, number]
  target: [number, number, number]
  /** 是否使用电影感弧线绕障运镜 */
  curved?: boolean
}

export interface ProximityAudioStatus {
  exhibitId: string
  title: string
  audioName: string
  intensity: number
}

export interface GalleryPreferences {
  sunElevation: number
  sunAzimuth: number
  spotlightsEnabled: boolean
  coveLightEnabled: boolean
  showGodRays: boolean
  lightingMood: LightingMood
  soundMode: SoundscapeMode
  soundVolume: number
}

interface GalleryState extends GalleryPreferences {
  cameraMode: CameraMode
  activeViewpoint: string
  walkCommand: WalkCommand | null
  viewpointCommand: ViewpointCommand | null
  focusPoseCommand: FocusPoseCommand | null
  hoverPoint: [number, number, number] | null
  hoverValid: boolean
  sceneReady: boolean

  /** 空间治愈环境音开关（需用户点击触发解锁浏览器音频策略） */
  soundEnabled: boolean
  /** 当前因走近画作正在轻柔播放的专属语音/音乐状态 */
  activeProximityAudio: ProximityAudioStatus | null

  setCameraMode: (mode: CameraMode) => void
  toggleCameraMode: () => void
  requestWalkTo: (point: [number, number, number]) => void
  requestViewpoint: (viewpointId: string) => void
  requestFocusPose: (
    camPos: [number, number, number],
    target: [number, number, number],
    curved?: boolean
  ) => void
  setHoverFloor: (point: [number, number, number] | null, valid: boolean) => void
  setLightingMood: (mood: LightingMood) => void
  setSoundEnabled: (enabled: boolean) => void
  toggleSoundEnabled: () => void
  setSoundMode: (mode: SoundscapeMode) => void
  setSoundVolume: (vol: number) => void
  setActiveProximityAudio: (status: ProximityAudioStatus | null) => void
  setSunElevation: (deg: number) => void
  setSunAzimuth: (deg: number) => void
  toggleSpotlights: () => void
  toggleCoveLight: () => void
  toggleGodRays: () => void
  applyPreferences: (prefs: Partial<GalleryPreferences>) => void
  getPreferencesSnapshot: () => GalleryPreferences
  setSceneReady: (ready: boolean) => void
  hydratePreferences: () => Promise<void>
}

const STORE_NAME = 'preferences'
const PREF_KEY = 'phase1-gallery-prefs'

async function persistPreferences(prefs: GalleryPreferences): Promise<void> {
  try {
    const db = await getGalleryDB()
    await db.put(STORE_NAME, prefs, PREF_KEY)
  } catch {
    // 忽略无痕模式或存储受限时的异常
  }
}

let cmdSeq = 1

export const useGalleryStore = create<GalleryState>((set, get) => ({
  cameraMode: 'walkthrough',
  activeViewpoint: 'entrance',
  walkCommand: null,
  viewpointCommand: null,
  focusPoseCommand: null,
  hoverPoint: null,
  hoverValid: false,
  sceneReady: false,

  sunElevation: SUN_CONFIG.BASE_ELEVATION_DEG,
  sunAzimuth: SUN_CONFIG.BASE_AZIMUTH_DEG,
  spotlightsEnabled: true,
  coveLightEnabled: true,
  showGodRays: true,
  lightingMood: 'afternoon',

  soundEnabled: false,
  soundMode: 'auto',
  soundVolume: 0.55,
  activeProximityAudio: null,

  setCameraMode: (mode) =>
    set({
      cameraMode: mode,
      activeViewpoint: mode === 'overview' ? 'overview' : get().activeViewpoint,
    }),

  toggleCameraMode: () => {
    const next: CameraMode = get().cameraMode === 'walkthrough' ? 'overview' : 'walkthrough'
    set({
      cameraMode: next,
      activeViewpoint: next === 'overview' ? 'overview' : 'entrance',
      viewpointCommand:
        next === 'overview'
          ? { id: ++cmdSeq, viewpointId: 'overview' }
          : { id: ++cmdSeq, viewpointId: 'return_walkthrough' },
    })
  },

  requestWalkTo: (point) =>
    set({
      walkCommand: { id: ++cmdSeq, point },
      activeViewpoint: 'custom',
    }),

  requestViewpoint: (viewpointId) => {
    const vp = VIEWPOINTS[viewpointId]
    set({
      cameraMode: vp ? vp.mode : 'walkthrough',
      activeViewpoint: viewpointId,
      viewpointCommand: { id: ++cmdSeq, viewpointId },
    })
  },

  requestFocusPose: (camPos, target, curved = true) =>
    set({
      cameraMode: 'walkthrough',
      activeViewpoint: 'inspect',
      focusPoseCommand: { id: ++cmdSeq, camPos, target, curved },
    }),

  setHoverFloor: (point, valid) => set({ hoverPoint: point, hoverValid: valid }),

  setLightingMood: (mood) => {
    set({
      lightingMood: mood,
      // 切换到阴雨或静谧夜晚时自动开启灯槽与射灯，呈现温馨/夜场美术馆质感
      spotlightsEnabled: mood === 'afternoon' ? get().spotlightsEnabled : true,
      coveLightEnabled: mood === 'afternoon' ? get().coveLightEnabled : true,
    })
    void persistPreferences(get().getPreferencesSnapshot())
  },

  setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),
  toggleSoundEnabled: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

  setSoundMode: (mode) => {
    set({ soundMode: mode })
    void persistPreferences(get().getPreferencesSnapshot())
  },

  setSoundVolume: (vol) => {
    set({ soundVolume: vol })
    void persistPreferences(get().getPreferencesSnapshot())
  },

  setActiveProximityAudio: (status) => set({ activeProximityAudio: status }),

  getPreferencesSnapshot: () => {
    const s = get()
    return {
      sunElevation: s.sunElevation,
      sunAzimuth: s.sunAzimuth,
      spotlightsEnabled: s.spotlightsEnabled,
      coveLightEnabled: s.coveLightEnabled,
      showGodRays: s.showGodRays,
      lightingMood: s.lightingMood,
      soundMode: s.soundMode,
      soundVolume: s.soundVolume,
    }
  },

  applyPreferences: (prefs) => {
    set((s) => ({
      sunElevation: prefs.sunElevation ?? s.sunElevation,
      sunAzimuth: prefs.sunAzimuth ?? s.sunAzimuth,
      spotlightsEnabled: prefs.spotlightsEnabled ?? s.spotlightsEnabled,
      coveLightEnabled: prefs.coveLightEnabled ?? s.coveLightEnabled,
      showGodRays: prefs.showGodRays ?? s.showGodRays,
      lightingMood: prefs.lightingMood ?? s.lightingMood,
      soundMode: prefs.soundMode ?? s.soundMode,
      soundVolume: prefs.soundVolume ?? s.soundVolume,
    }))
    void persistPreferences(get().getPreferencesSnapshot())
  },

  setSunElevation: (deg) => {
    set({ sunElevation: deg })
    void persistPreferences(get().getPreferencesSnapshot())
  },

  setSunAzimuth: (deg) => {
    set({ sunAzimuth: deg })
    void persistPreferences(get().getPreferencesSnapshot())
  },

  toggleSpotlights: () => {
    set((s) => ({ spotlightsEnabled: !s.spotlightsEnabled }))
    void persistPreferences(get().getPreferencesSnapshot())
  },

  toggleCoveLight: () => {
    set((s) => ({ coveLightEnabled: !s.coveLightEnabled }))
    void persistPreferences(get().getPreferencesSnapshot())
  },

  toggleGodRays: () => {
    set((s) => ({ showGodRays: !s.showGodRays }))
    void persistPreferences(get().getPreferencesSnapshot())
  },

  setSceneReady: (ready) => set({ sceneReady: ready }),

  hydratePreferences: async () => {
    try {
      const db = await getGalleryDB()
      const saved = (await db.get(STORE_NAME, PREF_KEY)) as Partial<GalleryPreferences> | undefined
      if (saved) {
        set({
          sunElevation: saved.sunElevation ?? SUN_CONFIG.BASE_ELEVATION_DEG,
          sunAzimuth: saved.sunAzimuth ?? SUN_CONFIG.BASE_AZIMUTH_DEG,
          spotlightsEnabled: saved.spotlightsEnabled ?? true,
          coveLightEnabled: saved.coveLightEnabled ?? true,
          showGodRays: saved.showGodRays ?? true,
          lightingMood: saved.lightingMood ?? 'afternoon',
          soundMode: saved.soundMode ?? 'auto',
          soundVolume: saved.soundVolume ?? 0.55,
        })
      }
    } catch {
      // 忽略异常，使用默认值
    }
  },
}))

export type { LightingMood, SoundscapeMode }

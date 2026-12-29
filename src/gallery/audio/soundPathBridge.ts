// @ts-expect-error — 声途主站音频引擎为原生 JS 模块
import { engine as soundPathEngine } from '../../audio/engine.js'

interface SoundPathSnapshot {
  playing: Record<string, boolean>
  volumes: Record<string, number>
  masterVol: number
}

interface SoundPathEngineAPI {
  snapshot: () => SoundPathSnapshot
  stopAll: () => void
  setMaster: (v: number) => void
  isPlaying: (id: string) => boolean
}

const spEngine = soundPathEngine as SoundPathEngineAPI

let savedBaseMaster: number | null = null
let isDuckingSoundPath = false

/**
 * 桥接「声途 Sound Path」现有 Web Audio 音频引擎：
 * 1. 检测声途主站当前是否有环境音正在播放（避免两边音频同时叠放打架）
 * 2. 当用户主动开启 3D 展厅独立音景时，柔和停止声途侧环境音
 * 3. 当用户保留声途环境音并在展厅靠近绑定语音/音乐的画作时，平滑压低声途总音量并在离开后恢复
 */
export const soundPathAudioBridge = {
  getPlayingNames(): string[] {
    try {
      const snap = spEngine.snapshot()
      return Object.keys(snap.playing || {})
    } catch {
      return []
    }
  },

  hasActiveAudio(): boolean {
    return this.getPlayingNames().length > 0
  },

  isRainPlaying(): boolean {
    try {
      return Boolean(spEngine.isPlaying('rain'))
    } catch {
      return false
    }
  },

  stopSoundPathAudio(): void {
    try {
      this.restoreMaster()
      if (this.hasActiveAudio()) {
        spEngine.stopAll()
      }
    } catch {
      // 忽略异常
    }
  },

  applyDucking(duckFactor: number): void {
    try {
      if (!this.hasActiveAudio()) {
        this.restoreMaster()
        return
      }
      const clamped = Math.min(Math.max(duckFactor, 0.2), 1.0)
      if (clamped >= 0.99) {
        this.restoreMaster()
        return
      }
      if (!isDuckingSoundPath) {
        savedBaseMaster = spEngine.snapshot().masterVol ?? 0.8
        isDuckingSoundPath = true
      }
      const base = savedBaseMaster ?? 0.8
      spEngine.setMaster(base * clamped)
    } catch {
      // 忽略异常
    }
  },

  restoreMaster(): void {
    try {
      if (isDuckingSoundPath && savedBaseMaster !== null) {
        spEngine.setMaster(savedBaseMaster)
      }
    } catch {
      // 忽略异常
    } finally {
      isDuckingSoundPath = false
      savedBaseMaster = null
    }
  },
}

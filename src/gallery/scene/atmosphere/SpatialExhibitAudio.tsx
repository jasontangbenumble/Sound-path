import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { GallerySoundscapeEngine } from '../../audio/soundscapeEngine'
import { soundPathAudioBridge } from '../../audio/soundPathBridge'
import { useGalleryStore } from '../../store/useGalleryStore'
import { useExhibitStore } from '../../store/useExhibitStore'

const PROXIMITY_OUTER_M = 2.85
const PROXIMITY_INNER_M = 1.15

function releaseAudio(el: HTMLAudioElement) {
  el.pause()
  el.removeAttribute('src')
  el.load()
}

/**
 * 空间治愈音景与单幅画作距离感应音频播放器
 * 1. 实时同步程序化环境音（舒缓钢琴 / 窗外细雨 / 暖风白噪）与当前光影氛围
 * 2. 监听 3D 相机到每幅绑定了语音/音乐片段画作的距离：
 *    走近（< 2.85m）或进入聚焦看画时轻柔淡入，自动柔和压低背景环境音（Ducking），走远后平滑淡出。
 */
export function SpatialExhibitAudio() {
  const { camera } = useThree()
  const [soundscapeEngine] = useState(() => new GallerySoundscapeEngine())

  const soundEnabled = useGalleryStore((s) => s.soundEnabled)
  const soundMode = useGalleryStore((s) => s.soundMode)
  const soundVolume = useGalleryStore((s) => s.soundVolume)
  const lightingMood = useGalleryStore((s) => s.lightingMood)
  const setActiveProximityAudio = useGalleryStore((s) => s.setActiveProximityAudio)

  const exhibits = useExhibitStore((s) => s.exhibits)
  const focusedId = useExhibitStore((s) => s.focusedId)

  // 管理每个绑定音频画作的 HTMLAudioElement 实例
  const audioMapRef = useRef<Map<string, { url: string; el: HTMLAudioElement }>>(new Map())
  const lastCheckRef = useRef(0)
  const lastReportedIdRef = useRef<string | null>(null)

  // 1. 同步主治愈环境音景引擎（开启展厅音景时自动停止声途主站环境音，避免双边音轨冲突）
  useEffect(() => {
    if (soundEnabled) {
      soundPathAudioBridge.stopSoundPathAudio()
    }
    soundscapeEngine.sync({
      enabled: soundEnabled,
      mode: soundMode,
      mood: lightingMood,
      volume: soundVolume,
    })
  }, [soundEnabled, soundMode, lightingMood, soundVolume, soundscapeEngine])

  // 2. 维护画作音频元素生命周期（新增/变更/移除时自动清理防内存泄漏）
  useEffect(() => {
    const map = audioMapRef.current
    const activeIds = new Set<string>()

    for (const ex of exhibits) {
      if (!ex.audioUrl) continue
      activeIds.add(ex.id)
      const prev = map.get(ex.id)
      if (!prev || prev.url !== ex.audioUrl) {
        if (prev) releaseAudio(prev.el)
        const el = new Audio(ex.audioUrl)
        el.loop = true
        el.preload = 'auto'
        el.volume = 0
        map.set(ex.id, { url: ex.audioUrl, el })
      }
    }

    for (const [id, entry] of map.entries()) {
      if (!activeIds.has(id)) {
        releaseAudio(entry.el)
        map.delete(id)
      }
    }
  }, [exhibits])

  useEffect(() => {
    const map = audioMapRef.current
    return () => {
      for (const { el } of map.values()) releaseAudio(el)
      map.clear()
      setActiveProximityAudio(null)
      soundPathAudioBridge.restoreMaster()
      soundscapeEngine.dispose()
    }
  }, [soundscapeEngine, setActiveProximityAudio])

  // 3. 空间距离感应播放与背景音平滑闪避
  const tmpPos = useRef(new THREE.Vector3())

  useFrame(({ clock }) => {
    const now = clock.getElapsedTime()
    if (now - lastCheckRef.current < 0.1) return
    lastCheckRef.current = now

    const map = audioMapRef.current
    const soundPathActive = soundPathAudioBridge.hasActiveAudio()
    const allowProximityAudio = soundEnabled || soundPathActive

    if (map.size === 0 || !allowProximityAudio) {
      for (const entry of map.values()) {
        if (!entry.el.paused) {
          entry.el.volume = Math.max(0, entry.el.volume - 0.18)
          if (entry.el.volume <= 0.01) entry.el.pause()
        }
      }
      soundscapeEngine.setDucking(1.0)
      soundPathAudioBridge.restoreMaster()
      if (lastReportedIdRef.current !== null) {
        lastReportedIdRef.current = null
        setActiveProximityAudio(null)
      }
      return
    }

    let strongestId: string | null = null
    let strongestProx = 0
    let strongestTitle = ''
    let strongestName = ''

    for (const ex of exhibits) {
      const entry = map.get(ex.id)
      if (!entry) continue

      tmpPos.current.set(ex.position[0], ex.position[1], ex.position[2])
      const dist = camera.position.distanceTo(tmpPos.current)

      let prox = 0
      if (focusedId === ex.id) {
        prox = 1.0
      } else if (dist < PROXIMITY_OUTER_M) {
        const t = THREE.MathUtils.clamp(
          (PROXIMITY_OUTER_M - dist) / (PROXIMITY_OUTER_M - PROXIMITY_INNER_M),
          0,
          1
        )
        prox = t * t * (3 - 2 * t)
      }

      if (prox > strongestProx) {
        strongestProx = prox
        strongestId = ex.id
        strongestTitle = ex.title
        strongestName = ex.audioName || '记忆语音片段'
      }

      const targetVol = prox * Math.min(1, soundVolume * 0.95)
      if (targetVol > 0.015) {
        if (entry.el.paused) {
          void entry.el.play().catch(() => {
            // 浏览器尚未解锁自动播放时静默等待用户交互
          })
        }
        entry.el.volume = THREE.MathUtils.lerp(entry.el.volume, targetVol, 0.25)
      } else if (!entry.el.paused) {
        entry.el.volume = THREE.MathUtils.lerp(entry.el.volume, 0, 0.3)
        if (entry.el.volume <= 0.01) {
          entry.el.volume = 0
          entry.el.pause()
        }
      }
    }

    // 根据靠近强度平滑压低背景钢琴/雨声或声途主站环境音，突出单幅画作的个人语音或音乐
    const duck = 1.0 - strongestProx * 0.68
    soundscapeEngine.setDucking(duck)
    if (soundPathActive) {
      soundPathAudioBridge.applyDucking(duck)
    }

    if (strongestId && strongestProx > 0.08) {
      if (lastReportedIdRef.current !== strongestId) {
        lastReportedIdRef.current = strongestId
        setActiveProximityAudio({
          exhibitId: strongestId,
          title: strongestTitle,
          audioName: strongestName,
          intensity: strongestProx,
        })
      }
    } else if (lastReportedIdRef.current !== null) {
      lastReportedIdRef.current = null
      setActiveProximityAudio(null)
    }
  })

  return null
}

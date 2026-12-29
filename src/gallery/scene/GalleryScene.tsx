import { Suspense, useEffect } from 'react'
import { useMuseumAssetCache } from '../assets/textureLoader'
import { GalleryShell } from './architecture/GalleryShell'
import { CentralPartitionWall } from './architecture/CentralPartitionWall'
import { ArchedWindowWall } from './architecture/ArchedWindowWall'
import { CeilingSystem } from './architecture/CeilingSystem'
import { SheerCurtains } from './atmosphere/SheerCurtains'
import { VolumetricSunbeams } from './atmosphere/VolumetricSunbeams'
import { DustMotes } from './atmosphere/DustMotes'
import { GalleryLighting } from './atmosphere/GalleryLighting'
import { SpatialExhibitAudio } from './atmosphere/SpatialExhibitAudio'
import { CameraRig } from './controls/CameraRig'
import { FloorHoverIndicator } from './controls/FloorHoverIndicator'
import { PostEffects } from './postprocessing/PostEffects'
import { useGalleryStore } from '../store/useGalleryStore'
import { ExhibitsManager } from './exhibits/ExhibitsManager'

/**
 * 拾光记忆馆 · 主 3D 展厅场景装配层（Phase 1–3 完整版）
 */
export function GalleryScene() {
  useMuseumAssetCache()
  return (
    <Suspense fallback={null}>
      <MuseumContents />
    </Suspense>
  )
}

function MuseumContents() {
  const setSceneReady = useGalleryStore((s) => s.setSceneReady)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  useEffect(() => {
    const timer = window.setTimeout(() => setSceneReady(true), 120)
    return () => window.clearTimeout(timer)
  }, [setSceneReady])

  const fogColor =
    lightingMood === 'night'
      ? '#070c18'
      : lightingMood === 'rainy'
        ? '#7b8a97'
        : '#f3e4cd'

  return (
    <>
      <color attach="background" args={[fogColor]} />
      {/* 随时间氛围同步的远景大气雾 */}
      <fog attach="fog" args={[fogColor, 20, 52]} />

      {/* 三氛围物理光影系统（午后暖阳 / 阴雨午后 / 静谧夜晚） */}
      <GalleryLighting />

      {/* 建筑主空间：12m × 9m × 4.2m */}
      <GalleryShell />
      <CentralPartitionWall />
      <ArchedWindowWall />
      <CeilingSystem />

      {/* 动态氛围：微风亚麻纱帘、穿窗体积光束、浮尘微粒与空间音景 */}
      <SheerCurtains />
      <VolumetricSunbeams />
      <DustMotes count={260} />
      <SpatialExhibitAudio />

      {/* 微距级 5 层写实相框、自动画作顶灯与自由布展引擎 */}
      <ExhibitsManager />

      {/* 地面漫步光环与电影感曲线运镜相机 */}
      <FloorHoverIndicator />
      <CameraRig />

      {/* N8AO + 聚焦景深 (DepthOfField) + 克制 Bloom + ACES_FILMIC + 暗角 */}
      <PostEffects />
    </>
  )
}

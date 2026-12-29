import { useMemo } from 'react'
import { useExhibitStore } from '../../store/useExhibitStore'
import { PhotoFrame } from './PhotoFrame'
import { ExhibitSpotlight } from './ExhibitSpotlight'
import { PlacementOverlay3D } from './PlacementOverlay3D'

const MAX_ACTIVE_REAL_SPOTLIGHTS = 6

/**
 * 展品总控层：
 * - 渲染所有从 IndexedDB 恢复与实时新挂的 5 层物理相框
 * - 为每幅画作在正上方自动配置专属物理射灯与洗墙聚光
 * - 挂载 Raycaster 自由挂画与激光对齐辅助层
 */
export function ExhibitsManager() {
  const exhibits = useExhibitStore((s) => s.exhibits)
  const selectedId = useExhibitStore((s) => s.selectedId)

  // 将实时物理 SpotLight 优先分配给当前选中作品及最新编辑的前 6 幅作品，兼顾极高光影质量与 60FPS 性能
  const realLightIds = useMemo(() => {
    const sorted = [...exhibits].sort((a, b) => {
      if (a.id === selectedId) return -1
      if (b.id === selectedId) return 1
      return b.updatedAt - a.updatedAt
    })
    return new Set(sorted.slice(0, MAX_ACTIVE_REAL_SPOTLIGHTS).map((e) => e.id))
  }, [exhibits, selectedId])

  return (
    <group name="gallery-exhibits-manager">
      {exhibits.map((ex) => (
        <group key={ex.id}>
          <PhotoFrame exhibit={ex} />
          <ExhibitSpotlight exhibit={ex} enableRealLight={realLightIds.has(ex.id)} />
        </group>
      ))}

      <PlacementOverlay3D />
    </group>
  )
}

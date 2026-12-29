import { lazy, Suspense, useEffect, useState } from 'react'
import { Landmark, TreePine } from 'lucide-react'
import { useGalleryStore } from './store/useGalleryStore'
import { useExhibitStore } from './store/useExhibitStore'
import { soundPathAudioBridge } from './audio/soundPathBridge'
import './gallery.css'

const ArtMuseum = lazy(() => import('./ArtMuseum'))
const ChristmasMemoryTree = lazy(() => import('./tree/ChristmasMemoryTree'))

interface MemoryGalleryProps {
  onExit: () => void
  initialPeriodId?: string
}

export default function MemoryGallery({ onExit, initialPeriodId }: MemoryGalleryProps) {
  const [entryPeriod] = useState(initialPeriodId)
  const [tree, setTree] = useState(() => new URLSearchParams(location.search).get('space') === 'tree')
  const [storageError, setStorageError] = useState(false)
  const uploadOpen = useExhibitStore(s => s.uploadModalOpen)

  useEffect(() => {
    let active = true
    const gallery = useGalleryStore.getState()
    const store = useExhibitStore.getState()
    void store.hydrateExhibits().catch(() => {
      if (active) setStorageError(true)
    })
    void gallery.hydratePreferences().then(() => {
      if (!active) return
      if (soundPathAudioBridge.isRainPlaying()) gallery.setLightingMood('rainy')
      else if (entryPeriod === 'night' || entryPeriod === 'midnight') gallery.setLightingMood('night')
    })
    return () => {
      active = false
      store.releaseExhibits()
    }
  }, [entryPeriod])

  function switchRoom(next: boolean) {
    if (next === tree) return
    setTree(next)
    const url = new URL(location.href)
    if (next) url.searchParams.set('space', 'tree')
    else url.searchParams.delete('space')
    history.replaceState(history.state, '', url)
  }

  return (
    <div className="sg-gallery-root" data-space={tree ? 'tree' : 'museum'} role="region" aria-label="回忆展厅">
      {!uploadOpen && (
        <nav className="sg-room-tabs" aria-label="切换展厅">
          <button aria-pressed={!tree} onClick={() => switchRoom(false)}>
            <Landmark size={16} />拾光美术馆
          </button>
          <button aria-pressed={tree} onClick={() => switchRoom(true)}>
            <TreePine size={16} />圣诞记忆树
          </button>
        </nav>
      )}
      {storageError && <div role="alert" className="sg-storage-error">本地相册未能打开，请允许此网站使用浏览器存储后刷新。</div>}
      <Suspense key={tree ? 'tree' : 'museum'} fallback={<div role="status" className="sg-room-loading">{tree ? '正在点亮圣诞树…' : '正在推开展厅之门…'}</div>}>
        {tree ? <ChristmasMemoryTree onExit={onExit} /> : <ArtMuseum onExit={onExit} />}
      </Suspense>
    </div>
  )
}

import { Suspense, useEffect, useState } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { ImagePlus } from 'lucide-react'
import { GalleryScene } from './scene/GalleryScene'
import { GalleryHUD } from './components/GalleryHUD'
import { LoadingOverlay } from './components/LoadingOverlay'
import { CuratorModal } from './components/CuratorModal'
import { ExhibitInspector } from './components/ExhibitInspector'
import { PostcardGuideCard } from './components/PostcardGuideCard'
import { useGalleryStore } from './store/useGalleryStore'
import { useExhibitStore } from './store/useExhibitStore'
import { soundPathAudioBridge } from './audio/soundPathBridge'

export default function ArtMuseum({ onExit }: { onExit: () => void }) {
  const [globalFileDrag, setGlobalFileDrag] = useState(false)
  const openUploadModal = useExhibitStore((s) => s.openUploadModal)
  const replaceExhibitPhoto = useExhibitStore((s) => s.replaceExhibitPhoto)
  useEffect(() => () => {
    useGalleryStore.setState({
      soundEnabled: false, sceneReady: false, cameraMode: 'walkthrough',
      activeViewpoint: 'entrance', walkCommand: null, viewpointCommand: null, focusPoseCommand: null,
      activeProximityAudio: null, hoverPoint: null, hoverValid: false,
    })
    soundPathAudioBridge.restoreMaster()
    const store = useExhibitStore.getState()
    store.cancelCurateMode()
    store.closeUploadModal()
    store.selectExhibit(null)
  }, [])

  // 全局文件拖入：若当前有选中/聚焦画作则直接替换其照片；否则打开新建挂画装裱弹窗
  const activeTargetId = useExhibitStore((s) => s.selectedId ?? s.focusedId)

  const handleDragOver = (e: React.DragEvent) => {
    if (!useExhibitStore.getState().uploadModalOpen && e.dataTransfer.types.includes('Files')) {
      e.preventDefault()
      setGlobalFileDrag(true)
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return
    setGlobalFileDrag(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setGlobalFileDrag(false)
    const store = useExhibitStore.getState()
    if (store.uploadModalOpen || store.curateMode !== 'idle') return
    const files = Array.from(e.dataTransfer.files).filter(file => file.type.startsWith('image/'))
    if (files.length > 1) {
      void store.addPhotos(files).then(({added, failed}) => {
        store.showToast(`已挂入${added.length} 张照片${failed ? '，未能添加 ' + failed + ' 张' : ''}`)
      }).catch(() => store.showToast('未能添加照片，请检查文件和本地存储空间'))
    } else if (files.length && activeTargetId) {
      void replaceExhibitPhoto(activeTargetId, files[0]).catch(() => store.showToast('更换失败，请检查文件和本地存储空间'))
    } else if (files.length) openUploadModal(files[0])
  }

  return (
    <div
      className="sg-museum"
      role="region"
      aria-label="拾光记忆馆 3D 回忆展览馆"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{
          fov: 50,
          near: 0.08,
          far: 140,
          position: [-1.15, 1.62, 5.15],
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <color attach="background" args={['#e9d8be']} />
        <Suspense fallback={null}>
          <GalleryScene />
        </Suspense>
      </Canvas>

      <GalleryHUD onExit={onExit} />
      <PostcardGuideCard />
      <ExhibitInspector />
      <CuratorModal />
      <LoadingOverlay />

      {globalFileDrag && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#1e1813]/72 backdrop-blur-sm">
          <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-amberwarm/75 bg-[#231b14]/88 px-12 py-10 text-center shadow-2xl">
            <ImagePlus className="mb-3 h-10 w-10 text-amberwarm" />
            <p className="font-serif text-lg tracking-[0.18em] text-cream-50">
              {activeTargetId
                ? '单张替换当前相框，多张自动布展'
                : '松开即可装裱并挂入拾光记忆馆'}
            </p>
            <p className="mt-1.5 text-xs text-cream-200/65">
              自动保持原图真实长宽比并压缩至 ≤1024px 收藏级纹理
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

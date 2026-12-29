import { useProgress } from '@react-three/drei'
import { useGalleryStore } from '../store/useGalleryStore'

/**
 * 温暖治愈系展馆启幕加载遮罩
 * 实时展示 2K PBR 材质与暖午后 HDRI 加载进度，就绪后丝滑淡出。
 */
export function LoadingOverlay() {
  const { active, progress } = useProgress()
  const sceneReady = useGalleryStore((s) => s.sceneReady)

  const isVisible = active || !sceneReady

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1e1813] transition-opacity duration-700 ${
        isVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <div className="flex flex-col items-center text-center">
        <span className="mb-3 h-2 w-2 rounded-full bg-amberwarm shadow-[0_0_18px_rgba(233,184,114,0.9)]" />
        <h2 className="font-serif text-2xl font-medium tracking-[0.28em] text-cream-50">
          拾光美术馆
        </h2>
        <p className="mt-2 text-xs tracking-[0.22em] text-cream-200/55">
          正在推开午后的展厅之门…
        </p>

        <div className="mt-7 h-[2px] w-52 overflow-hidden rounded-full bg-cream-200/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#d29a54] to-[#f7d8a3] transition-all duration-300"
            style={{ width: `${Math.max(8, Math.round(progress))}%` }}
          />
        </div>
        <span className="mt-2.5 font-mono text-[11px] tracking-widest text-cream-200/50">
          {Math.round(progress)}%
        </span>
      </div>
    </div>
  )
}

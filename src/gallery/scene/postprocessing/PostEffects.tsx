import { useMemo } from 'react'
import {
  EffectComposer,
  N8AO,
  Bloom,
  DepthOfField,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useExhibitStore } from '../../store/useExhibitStore'
import { useGalleryStore } from '../../store/useGalleryStore'

// n8ao 2.1.2 沿用 Pass.dispose() 的浅层清理。其内部全屏三角形还持有
// 共享几何体和着色器，深度图集还持有独立渲染目标。只补充释放这些包装对象。
type AOWrappers = Partial<Record<
  'copyQuad' | 'accumulationQuad' | 'effectShaderQuad' | 'depthDownsampleQuad' |
  'depthCopyPass' | 'depthMipAtlas',
  { dispose(): void }
>>

function trackAOPass(pass: AOWrappers | null) {
  if (!pass) return
  return () => {
    pass.copyQuad?.dispose()
    pass.accumulationQuad?.dispose()
    pass.effectShaderQuad?.dispose()
    pass.depthDownsampleQuad?.dispose()
    pass.depthCopyPass?.dispose()
    pass.depthMipAtlas?.dispose()
  }
}

/**
 * 拾光记忆馆 · 电影级后期处理管线（Phase 3 升级版）
 * - N8AO：暖褐调环境光遮蔽，消除踢脚线、拱窗与画框浮空感
 * - DepthOfField：聚焦看画模式下自动开启细腻浅景深（精准对焦当前画作 5 层实体，温柔虚化背景展厅）
 * - Bloom：克制泛光（夜晚与雨天略增强微晕氛围）
 * - ToneMapping (ACES_FILMIC) + 极轻微 Vignette
 */
export function PostEffects() {
  const focusedId = useExhibitStore((s) => s.focusedId)
  const exhibits = useExhibitStore((s) => s.exhibits)
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const focusedTarget = useMemo<[number, number, number] | null>(() => {
    if (!focusedId) return null
    const ex = exhibits.find((e) => e.id === focusedId)
    return ex ? ex.position : null
  }, [focusedId, exhibits])

  const bloomIntensity =
    lightingMood === 'night' ? 0.36 : lightingMood === 'rainy' ? 0.32 : 0.28
  const vignetteDarkness = lightingMood === 'night' ? 0.36 : 0.28

  return (
    <EffectComposer multisampling={4}>
      <N8AO
        ref={trackAOPass}
        aoRadius={0.62}
        distanceFalloff={1.15}
        intensity={lightingMood === 'night' ? 1.55 : 1.72}
        quality="medium"
        halfRes={false}
        color="#2c1f14"
      />
      {focusedTarget ? (
        <DepthOfField
          target={focusedTarget}
          worldFocusRange={2.2}
          bokehScale={2.4}
          resolutionScale={0.75}
        />
      ) : (
        <></>
      )}
      <Bloom
        mipmapBlur
        luminanceThreshold={1.14}
        luminanceSmoothing={0.28}
        intensity={bloomIntensity}
        radius={0.64}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette eskil={false} offset={0.26} darkness={vignetteDarkness} />
    </EffectComposer>
  )
}

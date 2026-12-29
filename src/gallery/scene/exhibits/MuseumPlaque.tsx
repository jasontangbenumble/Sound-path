import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

interface MuseumPlaqueProps {
  title: string
  date: string
  location?: string
  position: [number, number, number]
}

/**
 * 画框右下角墙面的极简微型美术馆展品铭牌（15.6cm × 7.4cm，带 3mm 立体浮雕厚板与背影）
 */
export function MuseumPlaque({ title, date, location, position }: MuseumPlaqueProps) {
  const { gl } = useThree()

  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 304
    const ctx = canvas.getContext('2d')

    if (ctx) {
      // 柔和象牙羊皮纸色底板，在强光下依然清晰可辨不刺眼
      ctx.fillStyle = '#ede4d4'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // 细暖褐外框暗线
      ctx.strokeStyle = 'rgba(92, 68, 44, 0.34)'
      ctx.lineWidth = 3
      ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32)

      // 顶部微型馆标
      ctx.fillStyle = '#7b5d3f'
      ctx.font = '600 20px "Inter", "Microsoft YaHei", sans-serif'
      ctx.fillText('SHIGUANG ARCHIVE', 42, 66)

      // 暖古铜装饰短线
      ctx.fillStyle = '#b48345'
      ctx.fillRect(42, 84, 52, 4)

      // 作品标题（深碳褐高对比衬线体，超长自动截断）
      ctx.fillStyle = '#1b150f'
      ctx.font = '700 44px "Noto Serif SC", "Songti SC", "Microsoft YaHei", Georgia, serif'
      const cleanTitle = title.trim() || '未命名拾光'
      const maxWidth = canvas.width - 84
      let drawTitle = cleanTitle
      while (ctx.measureText(drawTitle).width > maxWidth && drawTitle.length > 2) {
        drawTitle = drawTitle.slice(0, -1)
      }
      if (drawTitle !== cleanTitle) drawTitle += '…'
      ctx.fillText(drawTitle, 42, 156)

      // 日期与地点
      ctx.fillStyle = '#4e3c2b'
      ctx.font = '500 26px "Inter", "PingFang SC", "Microsoft YaHei", sans-serif'
      const metaLine = [date?.trim(), location?.trim()].filter(Boolean).join('  ·  ') || '私人典藏'
      ctx.fillText(metaLine, 42, 214)

      // 底部极简说明
      ctx.fillStyle = 'rgba(78, 60, 43, 0.65)'
      ctx.font = '500 18px "Inter", "Microsoft YaHei", sans-serif'
      ctx.fillText('Archival Pigment Print · Museum Rag Paper', 42, 258)
    }

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), 16)
    tex.needsUpdate = true
    return tex
  }, [title, date, location, gl])

  useOwnedResources(texture)

  const w = 0.156
  const h = 0.074

  return (
    <group name="museum-plaque" position={position}>
      {/* 2mm 黑色背衬垫片，使铭牌微微悬浮于墙面产生微阴影 */}
      <mesh position={[0, 0, 0.0012]} castShadow>
        <boxGeometry args={[w - 0.008, h - 0.008, 0.0024]} />
        <meshStandardMaterial color="#2a231d" roughness={0.92} />
      </mesh>

      {/* 3mm 厚暖白哑光美术馆展签板 */}
      <mesh position={[0, 0, 0.0038]} castShadow receiveShadow>
        <boxGeometry args={[w, h, 0.003]} />
        <meshStandardMaterial color="#f2eadc" roughness={0.84} metalness={0.0} />
      </mesh>

      {/* 正面高清印刷文字层 */}
      <mesh position={[0, 0, 0.0055]} receiveShadow>
        <planeGeometry args={[w - 0.002, h - 0.002]} />
        <meshStandardMaterial map={texture} roughness={0.82} metalness={0.0} envMapIntensity={0.28} />
      </mesh>
    </group>
  )
}

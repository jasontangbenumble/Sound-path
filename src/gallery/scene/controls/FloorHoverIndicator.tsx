import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGalleryStore } from '../../store/useGalleryStore'

/**
 * 地面漫步悬停与点击目标光环指示器
 * - 悬停于可行走区域时显示柔和的暖香槟金双层细环
 * - 点击目标位置后触发一圈温润的扩散涟漪反馈
 */
export function FloorHoverIndicator() {
  const hoverPoint = useGalleryStore((s) => s.hoverPoint)
  const hoverValid = useGalleryStore((s) => s.hoverValid)
  const walkCommand = useGalleryStore((s) => s.walkCommand)
  const cameraMode = useGalleryStore((s) => s.cameraMode)

  const hoverGroupRef = useRef<THREE.Group>(null)
  const outerRingRef = useRef<THREE.Mesh>(null)
  const rippleRef = useRef<THREE.Mesh>(null)
  const rippleMatRef = useRef<THREE.MeshBasicMaterial>(null)

  const [rippleOrigin, setRippleOrigin] = useState<[number, number, number] | null>(null)
  const rippleProgress = useRef(1)

  useEffect(() => {
    if (!walkCommand) return
    setRippleOrigin([walkCommand.point[0], 0.005, walkCommand.point[2]])
    rippleProgress.current = 0
  }, [walkCommand])

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()

    if (hoverGroupRef.current && hoverPoint && hoverValid) {
      hoverGroupRef.current.position.lerp(
        new THREE.Vector3(hoverPoint[0], 0.004, hoverPoint[2]),
        Math.min(1, delta * 22)
      )
      if (outerRingRef.current) {
        const s = 1 + Math.sin(t * 3.2) * 0.06
        outerRingRef.current.scale.set(s, s, 1)
      }
    }

    if (rippleRef.current && rippleMatRef.current && rippleProgress.current < 1) {
      rippleProgress.current = Math.min(1, rippleProgress.current + delta * 1.45)
      const p = rippleProgress.current
      const eased = 1 - Math.pow(1 - p, 3)
      const scale = 0.35 + eased * 1.65
      rippleRef.current.scale.set(scale, scale, 1)
      rippleMatRef.current.opacity = (1 - p) * 0.65
    }
  })

  const showHover = Boolean(hoverPoint && hoverValid && cameraMode === 'walkthrough')

  return (
    <group name="floor-walk-indicators">
      {/* 悬停可行走微光环 */}
      <group
        ref={hoverGroupRef}
        visible={showHover}
        position={hoverPoint ?? [0, -10, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <mesh ref={outerRingRef}>
          <ringGeometry args={[0.16, 0.185, 48]} />
          <meshBasicMaterial
            color="#f5d9a8"
            transparent
            opacity={0.72}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh>
          <circleGeometry args={[0.036, 24]} />
          <meshBasicMaterial
            color="#ffe8be"
            transparent
            opacity={0.78}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* 点击目的地扩散涟漪 */}
      {rippleOrigin && (
        <mesh
          ref={rippleRef}
          position={rippleOrigin}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.14, 0.18, 48]} />
          <meshBasicMaterial
            ref={rippleMatRef}
            color="#ffdfb0"
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  )
}

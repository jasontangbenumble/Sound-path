import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo } from 'react'
import * as THREE from 'three'
import { applyContinuousPerimeterUVs, usePBRTextureSet } from '../../assets/textureLoader'
import { CENTRAL_WALL, GALLERY } from '../constants'

/**
 * 构建圆角矩形 2D 轮廓（用于中央双面展墙及其配套踢脚线）
 */
function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const hw = width / 2
  const hd = depth / 2
  const r = Math.min(radius, hw, hd)
  const s = new THREE.Shape()

  s.moveTo(-hw + r, -hd)
  s.lineTo(hw - r, -hd)
  s.absarc(hw - r, -hd + r, r, -Math.PI / 2, 0, false)
  s.lineTo(hw, hd - r)
  s.absarc(hw - r, hd - r, r, 0, Math.PI / 2, false)
  s.lineTo(-hw + r, hd)
  s.absarc(-hw + r, hd - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-hw, -hd + r)
  s.absarc(-hw + r, -hd + r, r, Math.PI, (Math.PI * 3) / 2, false)
  s.closePath()
  return s
}

/**
 * 中央双面独立展墙（带柔和圆角端头、顶部倒角与连续 12cm 暖橡木踢脚线）
 * 雕塑感极简独立体块，前后双面均可作为 Phase 2 的核心记忆展面。
 */
export function CentralPartitionWall() {
  const plasterTex = usePBRTextureSet('plaster')
  const woodTex = usePBRTextureSet('wood')

  const geos = useMemo(() => {
    const bevel = CENTRAL_WALL.BEVEL_SIZE
    const skirtH = GALLERY.SKIRTING_HEIGHT
    const revealH = 0.01

    // 1. 展墙主体（位于踢脚线 + 1cm 暗影缝之上，带多段柔和圆角倒角）
    const bodyHeight = CENTRAL_WALL.HEIGHT - skirtH - revealH - bevel * 2
    const wallShape = createRoundedRectShape(
      CENTRAL_WALL.WIDTH - bevel * 2,
      CENTRAL_WALL.DEPTH - bevel * 2,
      CENTRAL_WALL.CORNER_RADIUS - bevel
    )
    const wallRaw = new THREE.ExtrudeGeometry(wallShape, {
      depth: bodyHeight,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 5,
      curveSegments: 28,
    })
    // Extrude 沿 +Z，旋转 -90°(X) 使其沿 +Y 向上生长
    wallRaw.rotateX(-Math.PI / 2)
    wallRaw.translate(0, skirtH + revealH + bevel, 0)
    wallRaw.computeVertexNormals()
    applyContinuousPerimeterUVs(wallRaw)

    // 2. 配套 12cm 圆角橡木踢脚线（略微内收 4mm，形成高端建筑悬浮阴影层次）
    const skirtShape = createRoundedRectShape(
      CENTRAL_WALL.WIDTH + 0.012,
      CENTRAL_WALL.DEPTH + 0.012,
      CENTRAL_WALL.CORNER_RADIUS + 0.006
    )
    const skirtRaw = new THREE.ExtrudeGeometry(skirtShape, {
      depth: skirtH + 0.002,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 28,
    })
    skirtRaw.rotateX(-Math.PI / 2)
    // 底部微嵌入地板 5mm，彻底杜绝底边漏光缝隙
    skirtRaw.translate(0, -0.005, 0)
    skirtRaw.computeVertexNormals()
    applyContinuousPerimeterUVs(skirtRaw)

    // 3. 1cm 深色建筑暗影收口条（隔开橡木踢脚线与微水泥墙体）
    const revealShape = createRoundedRectShape(
      CENTRAL_WALL.WIDTH - 0.022,
      CENTRAL_WALL.DEPTH - 0.022,
      CENTRAL_WALL.CORNER_RADIUS - 0.011
    )
    const revealRaw = new THREE.ExtrudeGeometry(revealShape, {
      depth: revealH + 0.012,
      bevelEnabled: false,
      curveSegments: 24,
    })
    revealRaw.rotateX(-Math.PI / 2)
    revealRaw.translate(0, skirtH - 0.004, 0)
    revealRaw.computeVertexNormals()

    return {
      wallGeo: wallRaw,
      skirtingGeo: skirtRaw,
      revealGeo: revealRaw,
    }
  }, [])
  useOwnedResources(geos)
  const { wallGeo, skirtingGeo, revealGeo } = geos

  return (
    <group
      name="central-double-sided-wall"
      position={[CENTRAL_WALL.CENTER_X, 0, CENTRAL_WALL.CENTER_Z]}
    >
      {/* 奶油色微水泥主体（带圆角与柔和倒角） */}
      <mesh geometry={wallGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={plasterTex.map}
          normalMap={plasterTex.normalMap}
          normalScale={new THREE.Vector2(0.44, 0.44)}
          roughnessMap={plasterTex.roughnessMap}
          roughness={0.91}
          aoMap={plasterTex.aoMap}
          aoMapIntensity={0.56}
          color="#f7f0e5"
          metalness={0.0}
          envMapIntensity={0.52}
        />
      </mesh>

      {/* 建筑暗影留缝 */}
      <mesh geometry={revealGeo}>
        <meshStandardMaterial color="#2c231c" roughness={0.94} />
      </mesh>

      {/* 12cm 圆角暖橡木踢脚线 */}
      <mesh geometry={skirtingGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={woodTex.map}
          normalMap={woodTex.normalMap}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          roughnessMap={woodTex.roughnessMap}
          roughness={0.62}
          aoMap={woodTex.aoMap}
          color="#d8be9b"
          envMapIntensity={0.7}
        />
      </mesh>
    </group>
  )
}

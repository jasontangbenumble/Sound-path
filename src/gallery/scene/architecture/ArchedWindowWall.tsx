import { useOwnedResources } from '../../assets/useOwnedResources'
import { useMemo } from 'react'
import * as THREE from 'three'
import { applyWorldBoxUVs, usePBRTextureSet } from '../../assets/textureLoader'
import { ARCH_WINDOWS, GALLERY } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'

/**
 * 构建右侧整面落地 3 联拱形窗建筑墙体 + 44cm 深内凹橡木窗台 + 精细橡木木格栅窗框
 * 以及窗外柔和的午后庭院远景与柔和暖阳背景。
 */
export function ArchedWindowWall() {
  const plasterTex = usePBRTextureSet('plaster')
  const woodTex = usePBRTextureSet('wood')

  const geos = useMemo(() => {
    const L = GALLERY.LENGTH
    const H = GALLERY.HEIGHT
    const T = GALLERY.WALL_THICKNESS
    const bevel = 0.008

    // 1. 整面带 3 个半圆拱形通高开洞的右侧建筑厚墙
    // 2D 坐标系：u ∈ [-6, +6] (旋转后映射到 -Z)，v ∈ [0, 4.2] (映射到 Y)
    const wallShape = new THREE.Shape()
    wallShape.moveTo(-L / 2, 0)
    wallShape.lineTo(L / 2, 0)
    wallShape.lineTo(L / 2, H)
    wallShape.lineTo(-L / 2, H)
    wallShape.closePath()

    const halfW = ARCH_WINDOWS.HALF_WIDTH
    const sillY = ARCH_WINDOWS.SILL_HEIGHT
    const springY = ARCH_WINDOWS.SPRING_HEIGHT
    const archR = ARCH_WINDOWS.ARCH_RADIUS

    for (const bayZ of ARCH_WINDOWS.BAY_CENTERS_Z) {
      const hole = new THREE.Path()
      hole.moveTo(bayZ - halfW, sillY)
      hole.lineTo(bayZ + halfW, sillY)
      hole.lineTo(bayZ + halfW, springY)
      hole.absarc(bayZ, springY, archR, 0, Math.PI, false)
      hole.lineTo(bayZ - halfW, sillY)
      hole.closePath()
      wallShape.holes.push(hole)
    }

    const wallExtrude = new THREE.ExtrudeGeometry(wallShape, {
      depth: T - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 40,
    })
    // ExtrudeGeometry 自身以世界米为单位输出 UVs，但侧面斜切需要统一世界米制三平面 UV
    wallExtrude.computeVertexNormals()
    applyWorldBoxUVs(wallExtrude)

    // 2. 单扇拱形窗的外圈弧形木框（位于起拱线之上）
    const frameThick = 0.058
    const frameDepth = 0.072
    const archFrameShape = new THREE.Shape()
    archFrameShape.absarc(0, 0, archR + 0.015, 0, Math.PI, false)
    archFrameShape.lineTo(-(archR - frameThick), 0)
    archFrameShape.absarc(0, 0, archR - frameThick, Math.PI, 0, true)
    archFrameShape.closePath()

    const archOuterFrame = new THREE.ExtrudeGeometry(archFrameShape, {
      depth: frameDepth,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
      curveSegments: 36,
    })
    archOuterFrame.center()
    applyWorldBoxUVs(archOuterFrame)

    // 拱顶装饰性内半圆细木格栅环（半径 = archR * 0.48）
    const innerR = archR * 0.46
    const innerThick = 0.032
    const innerRingShape = new THREE.Shape()
    innerRingShape.absarc(0, 0, innerR, 0, Math.PI, false)
    innerRingShape.lineTo(-(innerR - innerThick), 0)
    innerRingShape.absarc(0, 0, innerR - innerThick, Math.PI, 0, true)
    innerRingShape.closePath()

    const archInnerRing = new THREE.ExtrudeGeometry(innerRingShape, {
      depth: 0.048,
      bevelEnabled: false,
      curveSegments: 28,
    })
    archInnerRing.translate(0, 0, -0.024)
    applyWorldBoxUVs(archInnerRing)

    // 3. 拱形超白低铁玻璃面板（极微弱反光、不投射阴影）
    const glassShape = new THREE.Shape()
    glassShape.moveTo(-halfW + 0.02, sillY + 0.02)
    glassShape.lineTo(halfW - 0.02, sillY + 0.02)
    glassShape.lineTo(halfW - 0.02, springY)
    glassShape.absarc(0, springY, archR - 0.02, 0, Math.PI, false)
    glassShape.closePath()
    const glassPane = new THREE.ShapeGeometry(glassShape, 32)

    // 4. 44cm 深内凹暖色橡木窗台板（向室内微微挑出 3.2cm，前端柔和圆边）
    const sillShape = new THREE.Shape()
    const sillDepth = T + 0.045
    const sillH = 0.056
    const br = 0.012
    sillShape.moveTo(0, 0)
    sillShape.lineTo(sillDepth - br, 0)
    sillShape.absarc(sillDepth - br, br, br, -Math.PI / 2, 0, false)
    sillShape.lineTo(sillDepth, sillH - br)
    sillShape.absarc(sillDepth - br, sillH - br, br, 0, Math.PI / 2, false)
    sillShape.lineTo(0, sillH)
    sillShape.closePath()

    const sillWidth = ARCH_WINDOWS.WIDTH + 0.08
    const sillRaw = new THREE.ExtrudeGeometry(sillShape, {
      depth: sillWidth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 10,
    })
    sillRaw.translate(-0.032, 0, -sillWidth / 2)
    applyWorldBoxUVs(sillRaw)

    // 5. 右侧墙体底部连续 12cm 木质踢脚线（因窗台高 24cm，踢脚线可沿整面墙完整贯通！）
    const skirtShape = new THREE.Shape()
    const sh = GALLERY.SKIRTING_HEIGHT
    const sd = GALLERY.SKIRTING_DEPTH
    skirtShape.moveTo(0, 0)
    skirtShape.lineTo(sd, 0)
    skirtShape.lineTo(sd, sh - 0.0055)
    skirtShape.lineTo(sd - 0.0055, sh)
    skirtShape.lineTo(0, sh)
    skirtShape.closePath()
    const fullRightSkirting = new THREE.ExtrudeGeometry(skirtShape, {
      depth: L,
      bevelEnabled: false,
    })
    applyWorldBoxUVs(fullRightSkirting)

    // 6. 木格栅竖梃与横梃几何体
    const box = (w: number, h: number, d: number) =>
      applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d))
    const rectH = springY - sillY // 2.38m
    const sideJamb = box(0.072, rectH, 0.058)
    const bottomRail = box(0.072, 0.052, ARCH_WINDOWS.WIDTH - 0.04)
    const springTransom = box(0.072, 0.056, ARCH_WINDOWS.WIDTH - 0.04)
    const vertMullion = box(0.048, rectH - 0.04, 0.036)
    const horizMullion = box(0.046, 0.034, ARCH_WINDOWS.WIDTH - 0.08)
    const spokeLen = archR - innerR + 0.02
    const archSpoke = box(0.044, spokeLen, 0.032)

    return {
      wallGeo: wallExtrude,
      archOuterFrameGeo: archOuterFrame,
      archInnerRingGeo: archInnerRing,
      glassPaneGeo: glassPane,
      sillGeo: sillRaw,
      skirtPierGeos: fullRightSkirting,
      mullionGeos: {
        sideJamb,
        bottomRail,
        springTransom,
        vertMullion,
        horizMullion,
        archSpoke,
        rectH,
        innerR,
        spokeLen,
      },
    }
  }, [])
  useOwnedResources(geos)
  const {
    wallGeo,
    archOuterFrameGeo,
    archInnerRingGeo,
    glassPaneGeo,
    sillGeo,
    skirtPierGeos,
    mullionGeos,
  } = geos

  const woodMaterialProps = {
    map: woodTex.map,
    normalMap: woodTex.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: woodTex.roughnessMap,
    roughness: 0.6,
    aoMap: woodTex.aoMap,
    aoMapIntensity: 0.6,
    color: '#d4b58f',
    metalness: 0.0,
    envMapIntensity: 0.72,
  }

  // 木格栅横梃 Y 高度
  const horizTransomYs = [
    ARCH_WINDOWS.SILL_HEIGHT + 0.78,
    ARCH_WINDOWS.SILL_HEIGHT + 1.58,
  ]
  // 2 根细木竖梃将 2.36m 窗宽均分为 3 格优雅长比例
  const vertMullionZs = [-ARCH_WINDOWS.WIDTH / 6, ARCH_WINDOWS.WIDTH / 6]
  // 拱顶扇形木格栅辐条角度（35°, 90°, 145°）
  const spokeAngles = [Math.PI * 0.22, Math.PI * 0.5, Math.PI * 0.78]

  const frameX = GALLERY.HALF_W + ARCH_WINDOWS.FRAME_OFFSET_X

  return (
    <group name="right-arched-window-wall">
      {/* 1. 右侧 3 联落地拱形窗奶油色微水泥建筑厚墙 */}
      <mesh
        name="arched-plaster-wall"
        geometry={wallGeo}
        position={[GALLERY.HALF_W + 0.008, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={plasterTex.map}
          normalMap={plasterTex.normalMap}
          normalScale={new THREE.Vector2(0.42, 0.42)}
          roughnessMap={plasterTex.roughnessMap}
          roughness={0.93}
          aoMap={plasterTex.aoMap}
          aoMapIntensity={0.55}
          color="#f6efe4"
          envMapIntensity={0.48}
        />
      </mesh>

      {/* 右侧连续 12cm 木质踢脚线 + 暗影留缝 */}
      <mesh
        geometry={skirtPierGeos}
        position={[GALLERY.HALF_W, 0, GALLERY.HALF_L]}
        rotation={[0, Math.PI, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial {...woodMaterialProps} color="#d8be9b" roughness={0.64} />
      </mesh>
      <mesh position={[GALLERY.HALF_W - 0.003, GALLERY.SKIRTING_HEIGHT + 0.0035, 0]}>
        <boxGeometry args={[0.006, 0.007, GALLERY.LENGTH]} />
        <meshStandardMaterial color="#2a221c" roughness={0.95} />
      </mesh>

      {/* 2. 三联拱形木格栅窗、深内凹橡木窗台与低铁玻璃 */}
      {ARCH_WINDOWS.BAY_CENTERS_Z.map((bayZ, bayIdx) => (
        <group key={bayIdx} name={`arched-window-bay-${bayIdx}`} position={[0, 0, bayZ]}>
          {/* 44cm 深内凹暖色橡木窗台板 */}
          <mesh
            geometry={sillGeo}
            position={[GALLERY.HALF_W, ARCH_WINDOWS.SILL_HEIGHT - 0.026, 0]}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              {...woodMaterialProps}
              color="#d6b992"
              roughness={0.54}
              clearcoat={0.14}
              clearcoatRoughness={0.38}
            />
          </mesh>

          {/* 窗台底部微妙暗影收口条 */}
          <mesh position={[GALLERY.HALF_W - 0.015, ARCH_WINDOWS.SILL_HEIGHT - 0.031, 0]}>
            <boxGeometry args={[0.014, 0.008, ARCH_WINDOWS.WIDTH + 0.04]} />
            <meshStandardMaterial color="#382b21" roughness={0.95} />
          </mesh>

          {/* 内凹木格栅窗框组件 (位于 x = frameX) */}
          <group position={[frameX, 0, 0]}>
            {/* 左右竖向橡木外框 */}
            <mesh
              geometry={mullionGeos.sideJamb}
              position={[0, ARCH_WINDOWS.SILL_HEIGHT + mullionGeos.rectH / 2, -ARCH_WINDOWS.HALF_WIDTH + 0.028]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...woodMaterialProps} />
            </mesh>
            <mesh
              geometry={mullionGeos.sideJamb}
              position={[0, ARCH_WINDOWS.SILL_HEIGHT + mullionGeos.rectH / 2, ARCH_WINDOWS.HALF_WIDTH - 0.028]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...woodMaterialProps} />
            </mesh>

            {/* 下门槛木框与起拱线主横梁 */}
            <mesh
              geometry={mullionGeos.bottomRail}
              position={[0, ARCH_WINDOWS.SILL_HEIGHT + 0.05, 0]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...woodMaterialProps} />
            </mesh>
            <mesh
              geometry={mullionGeos.springTransom}
              position={[0, ARCH_WINDOWS.SPRING_HEIGHT, 0]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...woodMaterialProps} />
            </mesh>

            {/* 顶部弧形橡木外框 */}
            <mesh
              geometry={archOuterFrameGeo}
              position={[0, ARCH_WINDOWS.SPRING_HEIGHT + ARCH_WINDOWS.ARCH_RADIUS / 2 - 0.006, 0]}
              rotation={[0, Math.PI / 2, 0]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...woodMaterialProps} />
            </mesh>

            {/* 顶部扇形木格栅内半圆环 */}
            <mesh
              geometry={archInnerRingGeo}
              position={[0, ARCH_WINDOWS.SPRING_HEIGHT, 0]}
              rotation={[0, Math.PI / 2, 0]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...woodMaterialProps} />
            </mesh>

            {/* 拱顶扇形放射状木格栅辐条 */}
            {spokeAngles.map((angle, sIdx) => {
              const midR = mullionGeos.innerR + (ARCH_WINDOWS.ARCH_RADIUS - mullionGeos.innerR) / 2
              const ly = ARCH_WINDOWS.SPRING_HEIGHT + Math.sin(angle) * midR
              const lz = Math.cos(angle) * midR
              return (
                <mesh
                  key={sIdx}
                  geometry={mullionGeos.archSpoke}
                  position={[0, ly, lz]}
                  rotation={[Math.PI / 2 - angle, 0, 0]}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial {...woodMaterialProps} />
                </mesh>
              )
            })}

            {/* 窗格垂直细木竖梃 */}
            {vertMullionZs.map((mz, mIdx) => (
              <mesh
                key={mIdx}
                geometry={mullionGeos.vertMullion}
                position={[0, ARCH_WINDOWS.SILL_HEIGHT + mullionGeos.rectH / 2, mz]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial {...woodMaterialProps} />
              </mesh>
            ))}

            {/* 窗格水平细木横梃 */}
            {horizTransomYs.map((my, hIdx) => (
              <mesh
                key={hIdx}
                geometry={mullionGeos.horizMullion}
                position={[0, my, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial {...woodMaterialProps} />
              </mesh>
            ))}

            {/* 低铁超白玻璃面板（极轻建筑反光，不阻挡阳光阴影） */}
            <mesh
              geometry={glassPaneGeo}
              position={[0.04, 0, 0]}
              rotation={[0, -Math.PI / 2, 0]}
            >
              <meshPhysicalMaterial
                color="#fffbf2"
                transparent
                opacity={0.075}
                roughness={0.05}
                metalness={0.05}
                reflectivity={0.75}
                envMapIntensity={1.15}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* 3. 窗外温暖午后庭院建筑背景（柔和阳光露台、矮墙与远景柔和树影，杜绝空洞黑底） */}
      <ExteriorCourtyardBackdrop />
    </group>
  )
}

/**
 * 窗外温暖午后露台与极简建筑庭院远景
 * 简洁干净的石灰石露台与低矮暖白庭院矮墙，让午后暖阳与纯净天空自然充盈落地拱窗。
 */
function ExteriorCourtyardBackdrop() {
  const lightingMood = useGalleryStore((s) => s.lightingMood)

  const deckColor =
    lightingMood === 'night' ? '#182133' : lightingMood === 'rainy' ? '#8c969f' : '#ece2d0'
  const wallColor =
    lightingMood === 'night' ? '#1d273b' : lightingMood === 'rainy' ? '#9aa5af' : '#f7efe0'
  const wallEmissive =
    lightingMood === 'night' ? '#141e33' : lightingMood === 'rainy' ? '#8798a8' : '#f6dfc0'
  const wallEmissiveIntensity =
    lightingMood === 'night' ? 0.18 : lightingMood === 'rainy' ? 0.24 : 0.34

  return (
    <group name="exterior-afternoon-courtyard">
      {/* 室外浅石灰石露台地面 */}
      <mesh position={[10.2, -0.14, 0]} receiveShadow>
        <boxGeometry args={[11.2, 0.16, 26]} />
        <meshStandardMaterial
          color={deckColor}
          roughness={lightingMood === 'rainy' ? 0.42 : 0.9}
          metalness={0.0}
          envMapIntensity={lightingMood === 'rainy' ? 0.55 : 0.22}
        />
      </mesh>

      {/* 远处低矮暖白微水泥庭院围墙 */}
      <mesh position={[14.8, 0.52, 0]} receiveShadow>
        <boxGeometry args={[0.36, 1.18, 26]} />
        <meshStandardMaterial
          color={wallColor}
          emissive={wallEmissive}
          emissiveIntensity={wallEmissiveIntensity}
          roughness={0.92}
          metalness={0.0}
          envMapIntensity={0.2}
        />
      </mesh>

      {/* 庭院围墙顶部石材压顶 */}
      <mesh position={[14.8, 1.14, 0]}>
        <boxGeometry args={[0.44, 0.06, 26.1]} />
        <meshStandardMaterial
          color={wallColor}
          emissive={wallEmissive}
          emissiveIntensity={wallEmissiveIntensity * 0.7}
          roughness={0.82}
          metalness={0.0}
          envMapIntensity={0.22}
        />
      </mesh>
    </group>
  )
}

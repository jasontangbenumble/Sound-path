import * as THREE from 'three'

type ProfilePoint = [number, number] // [inwardFromOuterEdge, zDepth]

/**
 * 构建带真实 45° 斜接拼角与定制倒角剖面的博物馆级画框几何体
 * - 上下横框木纹/金属拉丝沿水平延伸，左右竖框沿垂直延伸，四角精准 45° 拼角
 * - 每个倒角切面采用独立硬边法线，近距离微距视角可捕捉细腻的高光倒角折线
 */
export function buildMiteredFrameGeometry(
  outerW: number,
  outerH: number,
  profile: ProfilePoint[],
  zOffset: number
): THREE.BufferGeometry {
  const hw = outerW / 2
  const hh = outerH / 2

  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []

  // 计算剖面每段在截面的累积弧长，用于精准米制 UV 映射
  const segDist: number[] = [0]
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i]
    const b = profile[(i + 1) % profile.length]
    segDist.push(segDist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }

  const pushQuad = (
    v0: THREE.Vector3,
    v1: THREE.Vector3,
    v2: THREE.Vector3,
    v3: THREE.Vector3,
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
    uv3: [number, number]
  ) => {
    const e1 = new THREE.Vector3().subVectors(v1, v0)
    const e2 = new THREE.Vector3().subVectors(v2, v0)
    const n = new THREE.Vector3().crossVectors(e1, e2).normalize()

    const verts = [v0, v1, v2, v0, v2, v3]
    const coords = [uv0, uv1, uv2, uv0, uv2, uv3]
    for (let k = 0; k < 6; k++) {
      positions.push(verts[k].x, verts[k].y, verts[k].z)
      normals.push(n.x, n.y, n.z)
      uvs.push(coords[k][0], coords[k][1])
    }
  }

  // 根据 4 条边生成对应的 3D 顶点函数（u 为距外沿向内缩进量，z 为局部深度）
  // 顺序保证右手螺旋法线朝外
  const sides: Array<{
    pStart: (u: number, z: number) => THREE.Vector3
    pEnd: (u: number, z: number) => THREE.Vector3
    lenStart: (u: number) => number
    lenEnd: (u: number) => number
  }> = [
    // 1. 顶边（左 -> 右）
    {
      pStart: (u, z) => new THREE.Vector3(-hw + u, hh - u, zOffset + z),
      pEnd: (u, z) => new THREE.Vector3(hw - u, hh - u, zOffset + z),
      lenStart: (u) => -hw + u,
      lenEnd: (u) => hw - u,
    },
    // 2. 右边（顶 -> 底）
    {
      pStart: (u, z) => new THREE.Vector3(hw - u, hh - u, zOffset + z),
      pEnd: (u, z) => new THREE.Vector3(hw - u, -hh + u, zOffset + z),
      lenStart: (u) => hh - u,
      lenEnd: (u) => -hh + u,
    },
    // 3. 底边（右 -> 左）
    {
      pStart: (u, z) => new THREE.Vector3(hw - u, -hh + u, zOffset + z),
      pEnd: (u, z) => new THREE.Vector3(-hw + u, -hh + u, zOffset + z),
      lenStart: (u) => hw - u,
      lenEnd: (u) => -hw + u,
    },
    // 4. 左边（底 -> 顶）
    {
      pStart: (u, z) => new THREE.Vector3(-hw + u, -hh + u, zOffset + z),
      pEnd: (u, z) => new THREE.Vector3(-hw + u, hh - u, zOffset + z),
      lenStart: (u) => -hh + u,
      lenEnd: (u) => hh - u,
    },
  ]

  for (const side of sides) {
    for (let i = 0; i < profile.length; i++) {
      const [u0, z0] = profile[i]
      const [u1, z1] = profile[(i + 1) % profile.length]
      const d0 = segDist[i]
      const d1 = segDist[i + 1]

      const a = side.pStart(u0, z0)
      const b = side.pEnd(u0, z0)
      const c = side.pEnd(u1, z1)
      const d = side.pStart(u1, z1)

      const lStart0 = side.lenStart(u0)
      const lEnd0 = side.lenEnd(u0)
      const lStart1 = side.lenStart(u1)
      const lEnd1 = side.lenEnd(u1)

      // 注意 winding order：确保截面按逆时针给出时法线精准朝外
      pushQuad(
        a,
        d,
        c,
        b,
        [lStart0, d0],
        [lStart1, d1],
        [lEnd1, d1],
        [lEnd0, d0]
      )
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return geo
}

/**
 * 构建美术馆级外框倒角剖面（带外侧 45° 倒角、微弧棱线与内侧压玻璃止口槽）
 */
export function createOuterFrameMoldingGeometry(
  outerW: number,
  outerH: number,
  moldingW: number,
  moldingD: number,
  standoffGap: number
): THREE.BufferGeometry {
  const outerChamfer = Math.min(0.0045, moldingW * 0.18)
  const innerBevel = Math.min(0.0028, moldingW * 0.12)
  const rabbetDepth = Math.max(0.007, moldingD * 0.24)

  // 剖面点按顺时针/外法线方向排列：[距外沿向内距离 u, 相对背板前移深度 z]
  const profile: ProfilePoint[] = [
    [0, 0], // 外后角
    [0, moldingD - outerChamfer], // 外侧面到前倒角起止
    [outerChamfer, moldingD], // 外前 45° 倒角顶
    [moldingW - innerBevel, moldingD], // 正面框条平面
    [moldingW, moldingD - innerBevel], // 内前 45° 细倒角
    [moldingW, moldingD - rabbetDepth], // 内侧玻璃卡口竖面
    [moldingW + 0.004, moldingD - rabbetDepth], // 卡口轻微延伸遮盖玻璃边
    [moldingW + 0.004, 0], // 背面内侧
  ]

  return buildMiteredFrameGeometry(outerW, outerH, profile, standoffGap)
}

/**
 * 构建 8-Ply 博物馆厚卡纸（Mat Board）：
 * 拥有真实 4.8mm 厚度与 45° 斜切白色内窗口倒角，在画芯边缘投出细腻真实微阴影
 */
export function createBeveledMatBoardGeometry(
  matW: number,
  matH: number,
  matMargin: number,
  zBack: number
): { faceGeo: THREE.BufferGeometry; bevelCoreGeo: THREE.BufferGeometry } {
  const thickness = 0.0048
  const bevelRun = 0.0042 // 45° 切口宽度
  const outerPad = 0.004 // 略微伸入外框止口，无缝隙
  const fullW = matW + outerPad * 2
  const fullH = matH + outerPad * 2
  const marginTotal = matMargin + outerPad

  // 1. 卡纸正面与外沿主体
  const mainProfile: ProfilePoint[] = [
    [0, 0],
    [0, thickness],
    [marginTotal - bevelRun, thickness],
    [marginTotal, 0],
  ]
  const faceGeo = buildMiteredFrameGeometry(fullW, fullH, mainProfile, zBack)

  // 2. 单独拆出 45° 纯白棉纸内切芯倒角面，便于赋予更明亮的纯棉切口反射色
  const bevelProfile: ProfilePoint[] = [
    [marginTotal - bevelRun, thickness + 0.0002],
    [marginTotal + 0.0002, 0.0002],
    [marginTotal - bevelRun, 0.0002],
  ]
  const bevelCoreGeo = buildMiteredFrameGeometry(fullW, fullH, bevelProfile, zBack)

  return { faceGeo, bevelCoreGeo }
}

/**
 * 拾光记忆馆 · 本地资产清单 (public/gallery-assets/)
 * 独立于「声途」原有 public/photos/ 目录，所有 2K PBR 材质与 HDRI 可同名直接替换。
 */

export interface PBRTexturePaths {
  id: string
  label: string
  source: string
  tileMeters: [number, number]
  albedo: string
  normal: string
  roughness: string
  ao: string
}

export const ASSET_MANIFEST = {
  hdri: {
    warmAfternoon: {
      id: 'warm-afternoon-hdri',
      label: '午后暖阳纯净天空 (2K HDR)',
      source: 'Poly Haven · qwantani_late_afternoon_puresky (CC0)',
      path: '/gallery-assets/hdri/warm_afternoon_2k.hdr',
    },
  },
  textures: {
    floor: {
      id: 'herringbone-oak-floor',
      label: '人字拼暖色橡木地板 (2K PBR)',
      source: 'Poly Haven · herringbone_parquet (CC0)',
      tileMeters: [1.85, 1.85],
      albedo: '/gallery-assets/textures/floor/albedo.jpg',
      normal: '/gallery-assets/textures/floor/normal.jpg',
      roughness: '/gallery-assets/textures/floor/roughness.jpg',
      ao: '/gallery-assets/textures/floor/ao.jpg',
    } satisfies PBRTexturePaths,
    plaster: {
      id: 'cream-microcement-plaster',
      label: '奶油色微水泥 / 灰泥墙面 (2K PBR)',
      source: 'Poly Haven · beige_wall_001 (CC0)',
      tileMeters: [2.4, 2.4],
      albedo: '/gallery-assets/textures/plaster/albedo.jpg',
      normal: '/gallery-assets/textures/plaster/normal.jpg',
      roughness: '/gallery-assets/textures/plaster/roughness.jpg',
      ao: '/gallery-assets/textures/plaster/ao.jpg',
    } satisfies PBRTexturePaths,
    wood: {
      id: 'warm-oak-trim',
      label: '暖色自然橡木饰面 (2K PBR)',
      source: 'Poly Haven · oak_veneer_01 (CC0)',
      tileMeters: [1.2, 1.2],
      albedo: '/gallery-assets/textures/wood/albedo.jpg',
      normal: '/gallery-assets/textures/wood/normal.jpg',
      roughness: '/gallery-assets/textures/wood/roughness.jpg',
      ao: '/gallery-assets/textures/wood/ao.jpg',
    } satisfies PBRTexturePaths,
    fabric: {
      id: 'linen-sheer-fabric',
      label: '半透明亚麻编织纱帘 (2K PBR)',
      source: 'Poly Haven · cotton_jersey (CC0)',
      tileMeters: [0.45, 0.45],
      albedo: '/gallery-assets/textures/fabric/albedo.jpg',
      normal: '/gallery-assets/textures/fabric/normal.jpg',
      roughness: '/gallery-assets/textures/fabric/roughness.jpg',
      ao: '/gallery-assets/textures/fabric/ao.jpg',
    } satisfies PBRTexturePaths,
  },
  models: {
    basePath: '/gallery-assets/models/',
  },
} as const

export type TextureSetKey = keyof typeof ASSET_MANIFEST.textures

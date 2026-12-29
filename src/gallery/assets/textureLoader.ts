import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useLoader, useThree } from '@react-three/fiber'
import { useEnvironment } from '@react-three/drei'
import { ASSET_MANIFEST, type PBRTexturePaths, type TextureSetKey } from './assetManifest'
import { useOwnedResources } from './useOwnedResources'

function paths({ albedo, normal, roughness, ao }: PBRTexturePaths) {
  return [albedo, normal, roughness, ao]
}

// 缓存由整个展馆共享。在 Suspense 外注册，即使加载过程中切换展厅也能清理。
let mountedMuseums = 0
export function useMuseumAssetCache() {
  useEffect(() => {
    mountedMuseums++
    return () => {
      mountedMuseums--
      queueMicrotask(() => {
        if (mountedMuseums) return
        for (const spec of Object.values(ASSET_MANIFEST.textures)) {
          useLoader.clear(THREE.TextureLoader, paths(spec))
        }
        useEnvironment.clear({ files: ASSET_MANIFEST.hdri.warmAfternoon.path })
      })
    }
  }, [])
}

// 用户 Blob 地址由共享展品库持有。视图只管理这次解码和上传至 GPU 的纹理。
export function useExhibitTexture(url?: string) {
  const gl = useThree((state) => state.gl)
  const [ready, setReady] = useState<{ url: string; texture: THREE.Texture } | null>(null)

  useEffect(() => {
    setReady(null)
    if (!url) return
    const image = new Image()
    image.crossOrigin = 'anonymous'
    let texture: THREE.Texture | undefined
    image.onload = () => {
      texture = new THREE.Texture(image)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), 16)
      texture.needsUpdate = true
      setReady({ url, texture })
    }
    image.src = url
    return () => {
      image.onload = null
      image.removeAttribute('src')
      texture?.dispose()
    }
  }, [url, gl])

  // 更换图片或取消布展时，旧纹理不能随新材质重新上传。
  return ready && ready.url === url ? ready.texture : null
}

export interface LoadedPBRTextures {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  aoMap: THREE.Texture
}

interface UsePBROptions {
  /** 覆盖默认重复次数（若不提供则使用 1 / tileMeters，以配合世界米制 UV） */
  repeat?: [number, number]
  /** 可选旋转角度（弧度） */
  rotation?: number
}

/**
 * 统一 PBR 四通道材质加载器（Albedo + Normal(GL) + Roughness + AO）
 * - 自动设置 sRGB / Linear 色彩空间
 * - 开启最高各向异性过滤（maxAnisotropy），确保地板与斜角墙面无模糊
 * - 默认配置世界米制平铺率（repeat = 1 / tileMeters）
 */
export function usePBRTextureSet(
  key: TextureSetKey,
  options?: UsePBROptions
): LoadedPBRTextures {
  const { gl } = useThree()
  const spec = ASSET_MANIFEST.textures[key]

  const [rawMap, rawNormal, rawRoughness, rawAo] = useLoader(THREE.TextureLoader, paths(spec))

  const repeatX = options?.repeat?.[0] ?? 1 / spec.tileMeters[0]
  const repeatY = options?.repeat?.[1] ?? 1 / spec.tileMeters[1]
  const rotation = options?.rotation ?? 0

  const textures = useMemo<LoadedPBRTextures>(() => {
    const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), 16)

    const configure = (source: THREE.Texture, isColor: boolean): THREE.Texture => {
      const tex = source.clone()
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      tex.repeat.set(repeatX, repeatY)
      tex.rotation = rotation
      tex.anisotropy = maxAniso
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.channel = 0
      tex.needsUpdate = true
      return tex
    }

    return {
      map: configure(rawMap, true),
      normalMap: configure(rawNormal, false),
      roughnessMap: configure(rawRoughness, false),
      aoMap: configure(rawAo, false),
    }
  }, [rawMap, rawNormal, rawRoughness, rawAo, repeatX, repeatY, rotation, gl])

  useOwnedResources(textures)
  return textures
}

/**
 * 为 BoxGeometry 或任意标准 BufferGeometry 写入真实世界米制三平面 UV
 * 让微水泥墙面、橡木踢脚线、吊顶在任意长宽高下贴图密度完全一致，杜绝拉伸感。
 */
export function applyWorldBoxUVs(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geometry.attributes.position
  const norm = geometry.attributes.normal
  if (!pos || !norm) return geometry

  const uvs = new Float32Array(pos.count * 2)

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const nz = Math.abs(norm.getZ(i))

    let u = 0
    let v = 0
    if (ny >= nx && ny >= nz) {
      // 顶面 / 底面
      u = x
      v = z
    } else if (nx >= ny && nx >= nz) {
      // ±X 侧面
      u = z
      v = y
    } else {
      // ±Z 正背面
      u = x
      v = y
    }

    uvs[i * 2] = u
    uvs[i * 2 + 1] = v
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  return geometry
}

/**
 * 为竖直拉伸的圆角墙体写入连续周长米制 UV，确保圆角倒角处贴图无缝衔接
 */
export function applyContinuousPerimeterUVs(
  geometry: THREE.BufferGeometry
): THREE.BufferGeometry {
  const pos = geometry.attributes.position
  const norm = geometry.attributes.normal
  if (!pos || !norm) return geometry

  const uvs = new Float32Array(pos.count * 2)

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ny = Math.abs(norm.getY(i))

    if (ny > 0.72) {
      // 顶部倒角/顶面
      uvs[i * 2] = x
      uvs[i * 2 + 1] = z
    } else {
      // 侧面与圆角端面：使用近似周长投影，无缝贴合
      const angle = Math.atan2(z, x)
      const isEndCap = Math.abs(norm.getX(i)) > 0.35
      uvs[i * 2] = isEndCap ? x + z * Math.sign(norm.getX(i)) + angle * 0.14 : x
      uvs[i * 2 + 1] = y
    }
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  return geometry
}

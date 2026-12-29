import { useEffect } from 'react'
import { BufferGeometry, Material, Texture } from 'three'

// R3F 会释放 JSX 子节点，但不会接管 geometry / material 属性和 primitive。
// 仅传入组件自己创建的稳定资源或资源集合，不遍历材质的贴图和 uniform。
export function useOwnedResources(resources: object) {
  useEffect(() => {
    return () => {
      // 在 Canvas 销毁渲染器前同步释放显存。dispose 保留 CPU 数据，
      // StrictMode 重新挂载时 Three 可按需重新上传。
      const visited = new Set<object>()
      function release(value: unknown) {
        if (!value || typeof value !== 'object' || visited.has(value)) return
        visited.add(value)
        if (value instanceof BufferGeometry || value instanceof Material || value instanceof Texture) {
          value.dispose()
        } else if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) {
          Object.values(value).forEach(release)
        }
      }
      release(resources)
    }
  }, [resources])
}

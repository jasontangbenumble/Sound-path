import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // 由 Vite 按动态入口提取共享模块。强制合并 three 与 @react-three 会让首页预加载另一展厅的依赖。
  optimizeDeps: {
    include: ['three', 'camera-controls', 'n8ao', 'postprocessing', 'idb', 'jszip'],
  },
})

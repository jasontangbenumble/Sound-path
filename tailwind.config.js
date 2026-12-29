/** @type {import('tailwindcss').Config} */
export default {
  // 仅扫描 3D 记忆展厅目录，保持「声途」主站零样式污染
  content: ['./src/gallery/**/*.{js,jsx,ts,tsx}'],
  corePlugins: {
    // 严格关闭 Tailwind 全局 Preflight 重置，确保声途原生 CSS 像素级不受影响
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#fcfaf6',
          100: '#f7f1e6',
          200: '#ede2d0',
          300: '#dfcdb3',
        },
        oak: {
          600: '#8d6643',
          700: '#6e4e32',
          800: '#4a3422',
          900: '#2d1f14',
        },
        amberwarm: '#e9b872',
      },
      fontFamily: {
        serif: [
          '"Noto Serif SC"',
          '"Songti SC"',
          '"Source Han Serif SC"',
          'Georgia',
          'serif',
        ],
        sans: [
          '"M PLUS 1"',
          '"Inter"',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'system-ui',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
}

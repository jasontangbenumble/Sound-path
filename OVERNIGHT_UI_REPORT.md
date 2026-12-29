# 声途 Sound Path · 晨间验收

2026-12-30 · 本地分支 `feat/ui-polish-mobile` · **构建、类型、禁用项及 9 组浏览器检查均通过。未推送，未部署。**

| 版本 | 本地 Commit |
| --- | --- |
| 开始时 `feat/3d-memory-gallery` 有未提交内容，先保存原工作区 | `3db1f2444f44503ba51b5b561fba950f4440b044` |
| 从该快照切分支后完成的功能、资源与检查脚本 | `6461b605462defbc612d49fac004eec882cc0ed8` |

本报告单独提交。运行 `git log -1 --format=%H -- OVERNIGHT_UI_REPORT.md` 可查看报告提交。下文清单以安全快照为基线。

## 1　定位与基线

- 时段、图片、渐变和分辨率选择在 `src/store/AppContext.jsx` 的 `PERIODS`、`PERIOD_PHOTOS`、`PERIOD_GRADIENTS`、`pickPhotoTier`。背景由 `src/App.jsx` 的 `SceneBackdrop` 渲染。桌面原图为本地 `public/photos/{id}.jpg` 与 `public/photos/2x/{id}.jpg`。
- 场景和胶片条为 `src/modules/Scene.jsx` 及其 `SceneDock`。原 `Range` 在 `src/components/SceneControls.jsx`，`src/styles/scene.css` 用 `--fill` 渐变、`writing-mode: vertical-lr` 与 RTL 绘制竖轨。桌面保留原 4px 轨道，六模块按任务书用 2px 暖金轨道。
- 场景衬线体由 `src/styles/scene.css` 的 `--sp-font` 引用 `public/fonts/scene/noto-serif-sc-500.woff2`。原字库只覆盖场景文案，子页补充同源 Noto Serif SC 500 子集。正文由 `src/index.css` 和 `src/styles/fonts.css` 定义。场景色沿用 `--sp-tint` 和 `--sp-accent`，六模块用 `#E8B87D` 与 `#F4EFE6`。项目已安装 `lucide-react`，沿用 `^0.460.0`。
- 改动前 `npm run build` 通过。Vite 8.2.1 处理 2,215 个模块，耗时 1.57 秒，已有展厅大包提示。

## 2　八张竖图与替换

由项目 2x 横图逐张选择焦点、调整天空或前景留白，输出 1080 × 1920 WebP，合计约 2.43 MiB。保留原图和授权记录。文件名中清晨、上午与原 ID 有区别。

| 时段 | 原 ID | 新增文件 | mobilePosition |
| --- | --- | --- | --- |
| 清晨 | dawn | `public/scenes/mobile/morning.webp` | 42% 42% |
| 上午 | morning | `public/scenes/mobile/forenoon.webp` | center 46% |
| 正午 | noon | `public/scenes/mobile/noon.webp` | 48% 38% |
| 午后 | afternoon | `public/scenes/mobile/afternoon.webp` | 55% 50% |
| 夕阳 | sunset | `public/scenes/mobile/sunset.webp` | 44% 32% |
| 黄昏 | dusk | `public/scenes/mobile/dusk.webp` | center 54% |
| 夜晚 | night | `public/scenes/mobile/night.webp` | 53% 46% |
| 深夜 | midnight | `public/scenes/mobile/midnight.webp` | 56% 42% |

替换时用同名 9:16 WebP 覆盖对应文件，更新图片来源，并将 `src/store/AppContext.jsx` 的 `MOBILE_V` 从 `v1` 递增。要调整焦点，修改该行 `mobile()` 的第二个参数。浏览器地址省略 `public`，例如 `/scenes/mobile/morning.webp?v=v1`。

在设置图片地址前用 `matchMedia` 判断宽度 ≤ 768px 或竖屏。正常切换只取当前构图，解码后叠入新帧，0.8 秒后清理旧帧。竖图失败时依次使用同一时段横图、备选横图及渐变天空。移动端加强上下暗幕并保留可横滑的胶片条。

## 3　六模块与静态门禁

逐项扫描 JSX 和配套 CSS。表内三个数字依次为 **Emoji、禁用色类或旧色变量、原生 range 残留**。原生滑块只在共享 `WarmSlider` 内定义。眉标、衬线标题、暗幕、玻璃卡片、1.5px Lucide 图标和胶囊按钮共用一套样式。

| 模块和改动的组件 | 改动与实测 | 扫描 |
| --- | --- | --- |
| 专注室 `src/components/FocusRoom.jsx` | 60 刻度、6 秒呼吸弧、意图、三模式、纵向调音、3 秒隐退与锁定。完成时触发一次颂钵音和涟漪，支持再来一轮与 5 分钟小憩 | 0 / 0 / 0 |
| 音乐 `src/modules/Music.jsx` | 6 张预设带播放声波，8 轨开关与音量、总音量、本地音乐。按原音轨权限区分免费可播放的 4 组与会员全部 6 组 | 0 / 0 / 0 |
| 运动 `src/modules/Sport.jsx`、`src/modules/Meditation.jsx` | 4 种运动、节拍器与同步律动点、4 组冥想。保留秒表、记圈和附近路线，定位被拒时展示示例路线 | 0 / 0 / 0 |
| 计划 `src/modules/Plan.jsx`、`src/modules/PlanPlans.jsx` | SVG 番茄钟、专注与休息分段、四档快捷时长和滑块。周期按日期交集筛选，目标日历与今日统计沿用现有存储 | 0 / 0 / 0 |
| 治疗 `src/modules/Therapy.jsx` | 4 张低饱和仪式卡、时长与呼吸标签、随倒计时同步的引导和暂停、底部健康提示 | 0 / 0 / 0 |
| 会员 `src/modules/Membership.jsx` | 三档定价、Plus 香槟金描边、10 行权益对比、勾选与短横图标。升级与退订仍为本地演示 | 0 / 0 / 0 |

## 4　构建与回归结果

- `npx tsc --noEmit` 退出 0。原项目含 TS/TSX，未配置编译器。本次补装 TypeScript 5.9.3 并启用严格检查。范围为项目 TS/TSX，JSX 另经构建、静态扫描和浏览器验证。按 `skipLibCheck: true` 跳过第三方声明，额外关闭该选项时，现有 n8ao、JSZip、Lucide 和 postprocessing 声明存在缺失或兼容问题。
- `npm run build` 退出 0。Vite 8.2.1 处理 2,222 个模块，1.15 秒生成 `dist/index.html`、5 个 JS 和 3 个 CSS。主 JS 312.27 kB（gzip 102.32 kB）。`MemoryGallery` 812.18 kB、`ArtMuseum` 581.65 kB、`ChristmasMemoryTree` 55.01 kB。前两者保留原有超 500 kB 提示，继续按需加载。
- `node scripts/check-ui.mjs` 验证禁用项、控件复用、8 个 WebP 与产物字节一致及构建分包。`git diff --check` 通过。`npm run lint` 退出 0，`AppContext.jsx` 仍有 14 条 Fast Refresh 混合导出警告。
- Chromium 生产预览检查覆盖 375、390、430、768 和 1440px。六模块无页面横向溢出，主屏导航、问候、侧栏、播放条和胶片条无交叠。真实触摸事件模拟横滑，八个时段各取一张竖图。另测旋转、快速切换、断图回退、桌面八张横图和 2x 档、跟随时间、收起展开、播放、音量及调音台。
- 专注室验证 F、Space、↑/↓、S、Esc、触屏唤醒和跨界面倒计时。模拟时间推进检查结束音调度、专注只记一次、小憩不计数。另测本地 WAV 开关与移除、会员重载、呼吸引导、番茄钟自动休息、计划与目标增删和刷新。附近路线使用模拟定位。
- 首页横竖图、试听和两个展厅入口可用。`/gallery`、`/gallery?space=tree`、`/#/gallery` 均载入 WebGL2 并可退出。隔离浏览器内的 IndexedDB v3 在切换前后保持 3 条示例展品 ID 和 3 个 JPEG 的大小与类型。未访问个人照片。启动页、3D 代码、路由逻辑、音频引擎、统计模块、场景页和时间轴组件均保持原样。

## 5　其余改动清单

第 2 节列出了新增的 8 张图片，第 3 节列出了修改的 8 个 JSX 文件。其余 21 个文件如下，共 37 个路径，含本报告。

| 变更 | 路径 |
| --- | --- |
| 修改 | `package.json`、`package-lock.json`、`public/fonts/scene/SOURCE.txt`、`public/photos/CREDITS.json` |
| 修改 | `src/App.jsx`、`src/components/ui.jsx`、`src/store/AppContext.jsx`、`src/styles/app.css`、`src/styles/scene.css` |
| 新增 | `public/fonts/scene/modules-500.woff2`、`src/components/ui/Warm.jsx`、`src/styles/warm.css` |
| 新增 | `src/styles/focus.css`、`src/styles/music.css`、`src/styles/sport.css`、`src/styles/plan.css`、`src/styles/therapy.css`、`src/styles/membership.css` |
| 新增 | `tsconfig.json`、`scripts/check-ui.mjs`、`OVERNIGHT_UI_REPORT.md` |

## 6　晨间验收

1. 在项目根目录执行下方命令。如本机没有安装依赖，先执行 `npm ci`。

```sh
git switch feat/ui-polish-mobile
npx tsc --noEmit
npm run build
node scripts/check-ui.mjs
npm run preview -- --host 127.0.0.1 --port 4173
```

2. 关闭旧无痕窗口，再用**全新无痕窗口**打开终端给出的地址（默认 `http://127.0.0.1:4173/`），绕开旧 PWA 缓存。无痕窗口使用独立存储，只检查示例照片。无需清空常用浏览器的站点数据。
3. 在 375–430px 竖屏横滑八时段，再切桌面。重点看明亮山湖与雪峰下的文案、时间轴和专注表盘。按 F 进入，试快捷键、锁定和静置。建议在实际手机上试听收尾音，并检查安全区和浏览器地址栏收放。
4. 逐一检查预设和混音、节拍和冥想、番茄钟和新建计划、四种引导、会员演示订阅。最后从启动页进入两处展厅并返回。
5. 满意后运行 `git remote -v` 核对远端。本工作区未配置远端。若本机也没有 `origin`，用 `git remote add origin <实际仓库的克隆地址>` 添加并再次核对。只在确认后手动推送功能分支。

```sh
git push -u origin feat/ui-polish-mobile
```

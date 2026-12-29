# 圣诞记忆树使用指南

## 本地预览

在 PowerShell 中运行以下命令。如果 5173 端口已有本项目的预览进程，可以直接访问链接。

```powershell
Set-Location -LiteralPath 'D:\sound-path'
npm run build
npm run preview -- --host localhost --port 5173 --strictPort
```

- [圣诞记忆树](http://localhost:5173/gallery?space=tree) 和 [拾光美术馆](http://localhost:5173/gallery) 都能从展厅顶部切换。
- 不打开摄像头也可以左右拖动旋转、用滚轮或底部「聚拢」「绽放」切换形态，点击或轻触相框阅读，点击空白处或按 Esc 收起。
- 照片、音频和手记保存在浏览器本地的 IndexedDB 数据库 `shiguang-memory-gallery-db`。使用同一个浏览器用户、协议、主机名和端口。localhost、127.0.0.1、局域网 IP 和公网域名分别存储。需要迁移时，从美术馆右上的备份工具导出 ZIP，再到新地址导入。

## 在手机上使用

- 在[声途首页](https://sutrek.asia/)点右上角「圣诞记忆树」，或[直接打开圣诞树](https://sutrek.asia/gallery?space=tree)。横屏时照片和手记并排显示。
- 单指拖动旋转，双指分开绽放，双指合拢聚成树。轻触一张照片放大，在照片上左右滑动翻页，向下滑动收起。
- 点右上角图片加号，在系统相册多选图片。右下角「相册」可以查找照片。点开照片后点「编辑」，在编辑框顶部点「保存手记」。
- 点左下角「手势」并允许前置摄像头。切到后台或离开展厅会关闭摄像头，返回后可再次开启。拒绝授权时仍可触屏操作。浏览器无法创建 3D 场景时会提供平面相册。
- 手机和电脑各自保存本站照片。首次在手机打开时，如需电脑上的照片，可使用上文的展厅备份导入功能。

## 批量上传和同步

1. 点击右上角「添加照片」（手机为图片加号），用 Ctrl 或 Shift 多选 JPG、PNG、WebP，也可直接拖入多个文件。新照片按比例压缩，长边最多 1024 像素。老照片不会因切换被重新压缩。
2. 未上传时展示 12 张预设明信片。上传后仅展示用户照片，每组最多 24 张。在「我的照片」里选择任意一张直接跳转到它所在的组。
3. 点开照片，在手记面板编辑标题、日期和正文，也可以更换照片。删除需二次确认，会同时移除两个展厅里的同一条记录和关联音频。
4. 切换到美术馆，在墙面上查看刚上传的照片。批量上传会自动找空位，单张也可通过美术馆「策展挂画」手动定位。若有未保存的照片，请检查图片能否打开、浏览器可用空间和展墙余量。
5. 刷新并切回圣诞树，确认修改仍然存在。清除网站数据、覆盖恢复或重置美术馆都会影响两个展厅，重要照片请另存原图。

## 摄像头与手势

在项目根目录运行 `npm run dev`，使用 Chrome 或 Edge 打开终端显示的本机地址并进入 `/gallery`。选择「圣诞记忆树」，点击左下角「开启手势摄像头」并允许摄像头访问。手机测试请通过 HTTPS 访问信任的站点，普通局域网 HTTP 地址一般无法请求摄像头权限。

让整只手在左下角预览中可见，抬手后应出现 21 个发光骨架点。动作保持约半秒，先后检查以下效果。

| 手势 | 预期效果 |
| --- | --- |
| 握拳，拇指靠拢 | 粒子和照片聚成树 |
| 五指展开，掌心朝镜头 | 树体散开成记忆星河 |
| 在预览中左右、上下移动手掌 | 场景跟随镜像方向旋转 |
| 拇指和食指指尖接触，其余手指放松伸展 | 最靠近画面中心的照片飞近，并出现文字手记 |
| 分开两指或把手移出画面 | 捏合选中的照片归位 |

点击「关闭手势摄像头」或切换展厅后，检查浏览器的摄像头使用指示。拒绝授权、摄像头断开或手势引擎加载失败时，可继续拖动、点击照片或使用底部按钮。

## 本地运行和资源恢复

手势默认关闭。开启后，浏览器在独立的 Web Worker 中使用 `@mediapipe/tasks-vision` 的 `HandLandmarker`，每次仅处理一帧。视频不上传，未申请麦克风。开发者工具中筛选 `mediapipe` 可以查看本机请求。仅加载适配浏览器的一个 WASM 版本。当前实现需要浏览器支持 Worker、OffscreenCanvas 和 WebGL 2。

资源已随项目提供。运行时所有文件均位于站点的 `/mediapipe/` 路径，无需访问外部模型地址。

- `public/mediapipe/hand.worker.js` 为项目的手势识别代码。
- `public/mediapipe/vision_bundle.js` 与 `public/mediapipe/wasm/vision_wasm*.{js,wasm}` 来自 `@mediapipe/tasks-vision@0.10.17`，采用 Apache 2.0 许可，随附 `LICENSE.txt`。
- `public/mediapipe/hand_landmarker.task` 为 Hand Landmarker float16 v1。SHA-256 校验值为 `FBC2A30080C3C557093B5DDFC334698132EB341044CCEE322CCF8BCF3607CDE1`。

只有当上述资源缺失或损坏时才需要恢复。确保项目中的 `hand.worker.js` 存在，在项目根目录的 PowerShell 中运行下列命令。若下载地址不可达，可从其他机器拷贝相同文件并比对校验值。

```powershell
npm ci
New-Item -ItemType Directory -Force public/mediapipe/wasm
Copy-Item node_modules/@mediapipe/tasks-vision/wasm/vision_wasm* public/mediapipe/wasm/
Copy-Item node_modules/@mediapipe/tasks-vision/vision_bundle.mjs public/mediapipe/vision_bundle.js
curl.exe -fL "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task" -o public/mediapipe/hand_landmarker.task
Get-FileHash public/mediapipe/hand_landmarker.task -Algorithm SHA256
npm run build
```

如果服务器对模型返回 HTML 页面，检查静态资源路由是否优先于单页应用回退规则。保留发布文件名 `vision_bundle.js`，EdgeOne 对 `.mjs` 可能返回 `application/octet-stream`，浏览器会拒绝执行。脚本应使用 JavaScript MIME 类型，WASM 应使用 `application/wasm`。

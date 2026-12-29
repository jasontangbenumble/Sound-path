import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { LoaderCircle, Video, VideoOff } from 'lucide-react'
import { HandFilter, type Point, type Pose } from './handPose'
import './gesture.css'

interface GestureHUDProps {
  onPose: (pose: Pose) => void
  onMove: (dx: number, dy: number) => void
  suspended: boolean
}

const hints = {
  waiting: '抬起一只手，掌心朝向镜头',
  neutral: '👋 移动旋转',
  move: '👋 移动旋转',
  open: '🖐 绽放记忆星河',
  fist: '✊ 聚拢圣诞树',
  pinch: '👌 捏合查阅回忆',
}
const chains = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]]

function drawHand(canvas: HTMLCanvasElement, points: Point[], aspect: number) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = Math.round(w / aspect)
  if (canvas.height !== h) canvas.height = h
  ctx.clearRect(0, 0, w, h)
  if (points.length !== 21) return
  ctx.shadowColor = '#ffaf39'
  ctx.shadowBlur = 9
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#ffd079'
  ctx.beginPath()
  for (const chain of chains) {
    const start = points[chain[0]]
    ctx.moveTo(start.x * w, start.y * h)
    for (const i of chain.slice(1)) ctx.lineTo(points[i].x * w, points[i].y * h)
  }
  ctx.stroke()
  ctx.fillStyle = '#fff5c9'
  for (const p of points) {
    ctx.beginPath()
    ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2)
    ctx.fill()
  }
}

const restore = `在项目根目录运行以下 PowerShell 命令后重新构建，详见 docs/gestures.md
npm ci
New-Item -ItemType Directory -Force public/mediapipe/wasm
Copy-Item node_modules/@mediapipe/tasks-vision/wasm/vision_wasm* public/mediapipe/wasm/
Copy-Item node_modules/@mediapipe/tasks-vision/vision_bundle.mjs public/mediapipe/vision_bundle.js
curl.exe -fL "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task" -o public/mediapipe/hand_landmarker.task`

export default function GestureHUD({ onPose, onMove, suspended }: GestureHUDProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [hint, setHint] = useState<keyof typeof hints>('waiting')
  const filter = useRef(new HandFilter())

  const reset = useEffectEvent(() => {
    if (filter.current.pose !== 'neutral') onPose('neutral')
    filter.current = new HandFilter()
    setHint('waiting')
  })
  const update = useEffectEvent((points: Point[], aspect: number) => {
    if (suspended) return
    const previous = filter.current.pose
    const result = filter.current.sample(points, aspect, performance.now())
    if (result.pose !== previous) onPose(result.pose)
    if (result.dx || result.dy) onMove(result.dx, result.dy)
    setHint(result.hint)
  })

  const pauseInference = useEffectEvent(() => suspended || document.hidden)

  useEffect(() => {
    if (!error) return
    const timer = window.setTimeout(() => setError(''), 5200)
    return () => window.clearTimeout(timer)
  }, [error])

  useEffect(() => {
    if (suspended) reset()
  }, [suspended])

  useEffect(() => {
    if (!enabled || !videoRef.current || !canvasRef.current) return
    const video = videoRef.current
    const canvas = canvasRef.current
    let stream: MediaStream | undefined
    let worker: Worker | undefined
    let stopped = false
    let raf = 0
    let watchdog = 0
    let lastTime = -1
    let lastFrame = -Infinity
    let aspect = 4 / 3
    const mobile = window.matchMedia('(pointer: coarse)').matches
    const frameInterval = mobile ? 67 : 45

    function stop() {
      if (stopped) return
      stopped = true
      cancelAnimationFrame(raf)
      clearTimeout(watchdog)
      window.removeEventListener('pagehide', onPageHide)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      stream?.getTracks().forEach((track) => track.stop())
      video.pause()
      video.srcObject = null
      if (worker) {
        const active = worker
        active.onmessage = active.onerror = null
        active.postMessage({ type: 'close' })
        // Even a worker stuck during WASM initialization must release its context.
        window.setTimeout(() => active.terminate(), 250)
      }
      reset()
    }
    function onPageHide() { leave() }
    function onVisibilityChange() {
      if (mobile && document.hidden) leave()
    }
    function leave(message = '') {
      if (stopped) return
      stop()
      setError(message)
      setEnabled(false)
    }
    function failModel(reason: unknown) {
      if (stopped) return
      console.warn('[声途] 手势引擎加载或推理失败', reason, restore)
      leave('手势引擎不可用，可拖动和点击照片')
    }

    // Wait for each worker reply before sending another frame: no queued
    // bitmaps when inference is slower than the camera or the 3D renderer.
    async function sendFrame(now: number) {
      if (stopped) return
      if (pauseInference() || video.readyState < 2 || video.currentTime === lastTime || now - lastFrame < frameInterval) {
        raf = requestAnimationFrame(sendFrame)
        return
      }
      lastTime = video.currentTime
      lastFrame = now
      aspect = video.videoWidth / video.videoHeight
      let bitmap: ImageBitmap | undefined
      try {
        bitmap = await createImageBitmap(video)
        if (stopped) return bitmap.close()
        worker!.postMessage({ bitmap, timestamp: now }, [bitmap])
      } catch (reason) {
        bitmap?.close()
        failModel(reason)
      }
    }

    async function start() {
      if (!window.isSecureContext) return leave('摄像头需使用 HTTPS 或 localhost')
      if (!navigator.mediaDevices?.getUserMedia) return leave('未找到摄像头，可拖动和点击照片')
      if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) {
        return leave('浏览器不支持手势，可拖动和点击照片')
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: mobile ? 480 : 640 }, height: { ideal: mobile ? 360 : 480 }, frameRate: { ideal: mobile ? 18 : 24 } },
          audio: false,
        })
        if (stopped) return stream.getTracks().forEach((track) => track.stop())
        stream.getVideoTracks()[0].onended = () => leave('摄像头已断开，可拖动和点击照片')
        video.srcObject = stream
        await video.play()
      } catch (reason) {
        const denied = reason instanceof DOMException && reason.name === 'NotAllowedError'
        return leave(denied ? '未获摄像头权限，可拖动和点击照片' : '摄像头不可用，可拖动和点击照片')
      }
      if (stopped) return
      try {
        watchdog = window.setTimeout(() => failModel('初始化超时'), 20000)
        worker = new Worker('/mediapipe/hand.worker.js?v=2')
        worker.onerror = (event) => {
          event.preventDefault()
          failModel(event.message)
        }
        worker.onmessage = ({ data }) => {
          if (stopped) return
          if (data.type === 'error') return failModel(data.message)
          if (data.type === 'ready') {
            clearTimeout(watchdog)
            setReady(true)
          } else {
            drawHand(canvas, data.points, aspect)
            update(data.points, aspect)
          }
          raf = requestAnimationFrame(sendFrame)
        }
      } catch (reason) {
        failModel(reason)
      }
    }

    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    void start()
    return stop
  }, [enabled])

  return (
    <aside className="tree-gesture" aria-label="手势控制" data-enabled={enabled}>
      {enabled && (
        <div className="tree-gesture-preview">
          <video ref={videoRef} playsInline muted autoPlay aria-hidden="true" />
          <canvas ref={canvasRef} width={480} height={360} aria-hidden="true" />
          <span className="tree-gesture-status" role="status">
            {!ready ? '正在连接…' : suspended ? '手势已暂停' : hints[hint]}
          </span>
        </div>
      )}
      {error && <p role="status" className="tree-gesture-error">{error}</p>}
      <button
        type="button"
        aria-pressed={enabled}
        aria-label={enabled ? '关闭手势摄像头' : '开启手势摄像头'}
        title="仅在此设备上识别手势"
        onClick={() => {
          setError('')
          setReady(false)
          setEnabled(!enabled)
        }}
      >
        {!enabled ? <Video size={17} /> : ready ? <VideoOff size={17} /> : <LoaderCircle size={17} />}
        <span className="ct-cam-wide">{enabled ? '关闭手势摄像头' : '开启手势摄像头'}</span>
        <span className="ct-cam-short">{enabled ? '关闭' : '手势'}</span>
      </button>
    </aside>
  )
}

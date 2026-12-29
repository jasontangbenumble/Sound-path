// Keep inference off the render thread. MediaPipe 0.10.17 loads its WASM
// bootstrap with importScripts(), so this worker must remain a classic worker.
let tracker

async function init() {
  // EdgeOne serves .mjs as application/octet-stream. Keep this ESM file under a .js name.
  const { FilesetResolver, HandLandmarker } = await import('./vision_bundle.js')
  const runtime = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
  tracker = await HandLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.58,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.55,
  })
  self.postMessage({ type: 'ready' })
}

function report(error) {
  self.postMessage({ type: 'error', message: String(error) })
}

self.onmessage = ({ data }) => {
  if (data.type === 'close') {
    tracker?.close()
    self.close()
    return
  }
  const { bitmap, timestamp } = data
  try {
    const { landmarks } = tracker.detectForVideo(bitmap, timestamp)
    self.postMessage({ type: 'landmarks', points: landmarks[0] ?? [] })
  } catch (error) {
    report(error)
  } finally {
    bitmap.close()
  }
}

init().catch(report)

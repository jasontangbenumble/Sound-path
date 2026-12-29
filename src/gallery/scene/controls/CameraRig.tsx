import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import { useFrame, useThree } from '@react-three/fiber'
import { CENTRAL_WALL, GALLERY, VIEWPOINTS, clampToWalkable } from '../constants'
import { useGalleryStore } from '../../store/useGalleryStore'
import { useExhibitStore } from '../../store/useExhibitStore'

CameraControls.install({ THREE })

const EYE_ORBIT_DIST = 0.24

interface CurvedFlightState {
  active: boolean
  startTimeMs: number
  durationMs: number
  curve: THREE.QuadraticBezierCurve3
  startDir: THREE.Vector3
  endDir: THREE.Vector3
  endPos: THREE.Vector3
  endNearTarget: THREE.Vector3
}

/**
 * 检测两点连线是否穿过中央双面隔断墙区域，自动计算绕行展墙弧线控制点
 */
function buildObstacleAwareCameraCurve(
  start: THREE.Vector3,
  end: THREE.Vector3
): { curve: THREE.QuadraticBezierCurve3; duration: number } {
  const mid = start.clone().lerp(end, 0.5)
  const wallZ = CENTRAL_WALL.CENTER_Z
  const minX = CENTRAL_WALL.CENTER_X - CENTRAL_WALL.WIDTH / 2 - 0.55
  const maxX = CENTRAL_WALL.CENTER_X + CENTRAL_WALL.WIDTH / 2 + 0.55

  const crossesWallZ =
    (start.z > wallZ + 0.1 && end.z < wallZ - 0.1) ||
    (start.z < wallZ - 0.1 && end.z > wallZ + 0.1)

  if (crossesWallZ) {
    const tCross = (wallZ - start.z) / (end.z - start.z)
    const xAtWall = start.x + (end.x - start.x) * tCross
    if (xAtWall >= minX && xAtWall <= maxX) {
      // 选择更近一侧的宽敞走廊绕行（东侧拱窗阳光长廊或西侧展廊）
      const eastCorridorX = 2.75
      const westCorridorX = -3.15
      const distEast = Math.abs(start.x - eastCorridorX) + Math.abs(end.x - eastCorridorX)
      const distWest = Math.abs(start.x - westCorridorX) + Math.abs(end.x - westCorridorX)
      const detourX = distEast <= distWest ? eastCorridorX : westCorridorX

      const control = new THREE.Vector3(
        detourX,
        GALLERY.EYE_HEIGHT,
        wallZ + (start.z > wallZ ? 0.35 : -0.35)
      )
      return {
        curve: new THREE.QuadraticBezierCurve3(start.clone(), control, end.clone()),
        duration: 1.85,
      }
    }
  }

  // 同侧画作间移动：加入优雅柔和的微弧后撤推镜，模拟真实观展步态
  const travel = end.clone().sub(start)
  const dist = travel.length()
  const perp = new THREE.Vector3(-travel.z, 0, travel.x)
  if (perp.lengthSq() > 1e-5) {
    perp.normalize()
    // 让微弧偏向展厅开阔中心侧
    const toCenter = new THREE.Vector3(0, 0, 0).sub(mid)
    if (perp.dot(toCenter) < 0) perp.negate()
    const arcOffset = Math.min(0.55, dist * 0.16)
    mid.addScaledVector(perp, arcOffset)
  }
  const [cx, cz] = clampToWalkable(mid.x, mid.z)
  mid.set(cx, (start.y + end.y) * 0.5, cz)

  return {
    curve: new THREE.QuadraticBezierCurve3(start.clone(), mid, end.clone()),
    duration: THREE.MathUtils.clamp(0.95 + dist * 0.14, 0.95, 1.55),
  }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/**
 * 基于 camera-controls 的三模式电影级相机漫游控制器：
 * - 第一人称阻尼漫步 & 点击地板行走 & WASD 移步
 * - 上帝俯瞰布展视角（一键平滑切换 + 自动隐藏吊顶）
 * - Phase 3：电影感曲线聚焦运镜（自动绕行中央展墙平滑穿梭至每一幅画作正前方最佳观赏位）
 */
export function CameraRig() {
  const { camera, gl } = useThree()
  const controlsRef = useRef<CameraControls | null>(null)
  const flightRef = useRef<CurvedFlightState | null>(null)

  const cameraMode = useGalleryStore((s) => s.cameraMode)
  const walkCommand = useGalleryStore((s) => s.walkCommand)
  const viewpointCommand = useGalleryStore((s) => s.viewpointCommand)
  const focusPoseCommand = useGalleryStore((s) => s.focusPoseCommand)
  const curateMode = useExhibitStore((s) => s.curateMode)

  const lastWalkPose = useRef<{
    pos: THREE.Vector3
    target: THREE.Vector3
  }>({
    pos: new THREE.Vector3(...VIEWPOINTS.entrance.position),
    target: new THREE.Vector3(...VIEWPOINTS.entrance.target),
  })

  const pressedKeys = useRef<Set<string>>(new Set())

  // 1. 初始化 CameraControls 实例
  useEffect(() => {
    const controls = new CameraControls(camera, gl.domElement)
    controlsRef.current = controls

    controls.smoothTime = 0.34
    controls.draggingSmoothTime = 0.14
    controls.restThreshold = 0.0025

    const initPos = new THREE.Vector3(...VIEWPOINTS.entrance.position)
    const initLook = new THREE.Vector3(...VIEWPOINTS.entrance.target)
    const dir = initLook.clone().sub(initPos).normalize()
    const nearTarget = initPos.clone().addScaledVector(dir, EYE_ORBIT_DIST)

    controls.setLookAt(
      initPos.x,
      initPos.y,
      initPos.z,
      nearTarget.x,
      nearTarget.y,
      nearTarget.z,
      false
    )

    lastWalkPose.current = {
      pos: initPos.clone(),
      target: nearTarget.clone(),
    }

    // 任一主动拖拽/滚轮操作立即中止自动曲线运镜，把控制权无缝交还给用户
    const stopFlight = () => {
      if (flightRef.current?.active) {
        flightRef.current.active = false
      }
    }

    const handleWheel = (e: WheelEvent) => {
      stopFlight()
      const mode = useGalleryStore.getState().cameraMode
      if (mode !== 'walkthrough') return
      e.preventDefault()

      // 滚轮主动移步时柔和退出聚焦看画模式
      if (useExhibitStore.getState().focusedId) {
        useExhibitStore.getState().exitFocusMode()
      }

      const pos = new THREE.Vector3()
      const tgt = new THREE.Vector3()
      controls.getPosition(pos)
      controls.getTarget(tgt)

      const forward = tgt.clone().sub(pos)
      forward.y = 0
      if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1)
      forward.normalize()

      const step = THREE.MathUtils.clamp(-e.deltaY * 0.0045, -0.85, 0.85)
      const [nx, nz] = clampToWalkable(pos.x + forward.x * step, pos.z + forward.z * step)

      const lookDir = tgt.clone().sub(pos).normalize()
      const newTgtX = nx + lookDir.x * EYE_ORBIT_DIST
      const newTgtY = THREE.MathUtils.clamp(
        GALLERY.EYE_HEIGHT + lookDir.y * EYE_ORBIT_DIST,
        GALLERY.EYE_HEIGHT - 0.18,
        GALLERY.EYE_HEIGHT + 0.18
      )
      const newTgtZ = nz + lookDir.z * EYE_ORBIT_DIST

      controls.smoothTime = 0.28
      void controls.setLookAt(nx, GALLERY.EYE_HEIGHT, nz, newTgtX, newTgtY, newTgtZ, true)
    }

    const dom = gl.domElement
    dom.addEventListener('wheel', handleWheel, { passive: false })
    dom.addEventListener('pointerdown', stopFlight)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      pressedKeys.current.add(e.code)
      if (e.code === 'KeyO') {
        stopFlight()
        useExhibitStore.getState().exitFocusMode()
        useGalleryStore.getState().toggleCameraMode()
      } else if (e.code === 'Escape') {
        if (useExhibitStore.getState().focusedId) {
          useExhibitStore.getState().exitFocusMode()
        }
      } else if (e.code === 'ArrowRight' && useExhibitStore.getState().focusedId) {
        useExhibitStore.getState().stepTourExhibit(1)
      } else if (e.code === 'ArrowLeft' && useExhibitStore.getState().focusedId) {
        useExhibitStore.getState().stepTourExhibit(-1)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.current.delete(e.code)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)

    return () => {
      dom.removeEventListener('wheel', handleWheel)
      dom.removeEventListener('pointerdown', stopFlight)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      controls.dispose()
      controlsRef.current = null
    }
  }, [camera, gl])

  // 2. 根据相机模式与策展拖动状态动态切换交互物理参数
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return

    if (curateMode === 'dragging') {
      controls.mouseButtons.left = CameraControls.ACTION.NONE
      controls.touches.one = CameraControls.ACTION.NONE
      return
    }

    if (cameraMode === 'walkthrough') {
      controls.azimuthRotateSpeed = -0.44
      controls.polarRotateSpeed = -0.36
      controls.minDistance = 0.16
      controls.maxDistance = 0.42
      controls.minPolarAngle = Math.PI * 0.24
      controls.maxPolarAngle = Math.PI * 0.74
      controls.mouseButtons.left = CameraControls.ACTION.ROTATE
      controls.mouseButtons.right = CameraControls.ACTION.NONE
      controls.mouseButtons.wheel = CameraControls.ACTION.NONE
      controls.touches.one = CameraControls.ACTION.TOUCH_ROTATE
      controls.touches.two = CameraControls.ACTION.NONE
    } else {
      controls.azimuthRotateSpeed = 0.58
      controls.polarRotateSpeed = 0.52
      controls.minDistance = 5.8
      controls.maxDistance = 24.0
      controls.minPolarAngle = 0.08
      controls.maxPolarAngle = Math.PI * 0.44
      controls.dollySpeed = 0.85
      controls.truckSpeed = 1.0
      controls.mouseButtons.left = CameraControls.ACTION.ROTATE
      controls.mouseButtons.right = CameraControls.ACTION.TRUCK
      controls.mouseButtons.wheel = CameraControls.ACTION.DOLLY
      controls.touches.one = CameraControls.ACTION.TOUCH_ROTATE
      controls.touches.two = CameraControls.ACTION.TOUCH_DOLLY_TRUCK
    }
  }, [cameraMode, curateMode])

  // 3. 响应点击地板自动平滑漫步指令
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !walkCommand) return
    if (flightRef.current) flightRef.current.active = false

    const curPos = new THREE.Vector3()
    const curTgt = new THREE.Vector3()
    controls.getPosition(curPos)
    controls.getTarget(curTgt)

    const [tx, tz] = clampToWalkable(walkCommand.point[0], walkCommand.point[2])
    const travel = new THREE.Vector3(tx - curPos.x, 0, tz - curPos.z)
    const curForward = curTgt.clone().sub(curPos)
    curForward.y = 0

    if (curForward.lengthSq() < 1e-5) curForward.set(0, 0, -1)
    curForward.normalize()

    let desiredDir = curForward.clone()
    if (travel.length() > 0.35) {
      travel.normalize()
      desiredDir = curForward.lerp(travel, 0.42).normalize()
    }

    const nextTgtX = tx + desiredDir.x * EYE_ORBIT_DIST
    const nextTgtY = GALLERY.EYE_HEIGHT - 0.02
    const nextTgtZ = tz + desiredDir.z * EYE_ORBIT_DIST

    controls.smoothTime = 0.52
    void controls.setLookAt(tx, GALLERY.EYE_HEIGHT, tz, nextTgtX, nextTgtY, nextTgtZ, true)

    lastWalkPose.current = {
      pos: new THREE.Vector3(tx, GALLERY.EYE_HEIGHT, tz),
      target: new THREE.Vector3(nextTgtX, nextTgtY, nextTgtZ),
    }
  }, [walkCommand])

  // 4. 响应预设机位与「上帝俯瞰布展视角」一键平滑切换
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !viewpointCommand) return
    if (flightRef.current) flightRef.current.active = false

    if (viewpointCommand.viewpointId === 'overview') {
      const p = new THREE.Vector3()
      const t = new THREE.Vector3()
      controls.getPosition(p)
      controls.getTarget(t)
      if (p.y < 3.5) {
        lastWalkPose.current = { pos: p, target: t }
      }

      const ov = VIEWPOINTS.overview
      controls.smoothTime = 0.58
      void controls.setLookAt(
        ov.position[0],
        ov.position[1],
        ov.position[2],
        ov.target[0],
        ov.target[1],
        ov.target[2],
        true
      )
      return
    }

    if (viewpointCommand.viewpointId === 'return_walkthrough') {
      const { pos, target } = lastWalkPose.current
      controls.smoothTime = 0.55
      void controls.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, true)
      return
    }

    const vp = VIEWPOINTS[viewpointCommand.viewpointId]
    if (!vp) return

    controls.smoothTime = 0.52
    if (vp.mode === 'overview') {
      void controls.setLookAt(
        vp.position[0],
        vp.position[1],
        vp.position[2],
        vp.target[0],
        vp.target[1],
        vp.target[2],
        true
      )
    } else {
      const p = new THREE.Vector3(...vp.position)
      const look = new THREE.Vector3(...vp.target)
      const dir = look.clone().sub(p).normalize()
      const nearTgt = p.clone().addScaledVector(dir, EYE_ORBIT_DIST)

      void controls.setLookAt(p.x, p.y, p.z, nearTgt.x, nearTgt.y, nearTgt.z, true)
      lastWalkPose.current = { pos: p, target: nearTgt }
    }
  }, [viewpointCommand])

  // 4.5 Phase 3 电影感曲线聚焦运镜（自动绕行中央展墙平滑抵达画作正前方）
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !focusPoseCommand) return

    const curPos = new THREE.Vector3()
    const curTgt = new THREE.Vector3()
    controls.getPosition(curPos)
    controls.getTarget(curTgt)

    const endPos = new THREE.Vector3(...focusPoseCommand.camPos)
    const lookPoint = new THREE.Vector3(...focusPoseCommand.target)
    const endDir = lookPoint.clone().sub(endPos).normalize()
    const endNearTarget = endPos.clone().addScaledVector(endDir, EYE_ORBIT_DIST)

    // 如果当前从俯瞰视角直接点击画作，使用 camera-controls 平滑降落；
    // 若在室内漫游中，启用贝塞尔绕障弧线运镜
    if (focusPoseCommand.curved && curPos.y < 3.5 && curPos.distanceTo(endPos) > 0.2) {
      const startDir = curTgt.clone().sub(curPos).normalize()
      const { curve, duration } = buildObstacleAwareCameraCurve(curPos, endPos)
      flightRef.current = {
        active: true,
        startTimeMs: performance.now(),
        durationMs: duration * 1000,
        curve,
        startDir,
        endDir,
        endPos,
        endNearTarget,
      }
    } else {
      if (flightRef.current) flightRef.current.active = false
      controls.smoothTime = 0.56
      void controls.setLookAt(
        endPos.x,
        endPos.y,
        endPos.z,
        endNearTarget.x,
        endNearTarget.y,
        endNearTarget.z,
        true
      )
    }

    lastWalkPose.current = { pos: endPos.clone(), target: endNearTarget.clone() }
  }, [focusPoseCommand])

  // 5. 每帧驱动曲线运镜、camera-controls 阻尼更新 & 键盘漫步
  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls) return
    const dt = Math.min(delta, 0.05)

    // 驱动电影感贝塞尔曲线运镜（基于真实挂钟时间，确保任何帧率下都能准时流畅到达）
    const flight = flightRef.current
    if (flight?.active) {
      const elapsedMs = performance.now() - flight.startTimeMs
      const rawT = Math.min(1, elapsedMs / Math.max(flight.durationMs, 1))
      const t = easeInOutCubic(rawT)

      const p = flight.curve.getPoint(t)
      // 视线朝向平滑从原方向过渡到画作正前方，在绕墙中途自然朝前进方向微倾
      const dir = flight.startDir.clone().lerp(flight.endDir, t).normalize()
      const tgt = p.clone().addScaledVector(dir, EYE_ORBIT_DIST)

      controls.setLookAt(p.x, p.y, p.z, tgt.x, tgt.y, tgt.z, false)

      if (rawT >= 1) {
        flight.active = false
        controls.setLookAt(
          flight.endPos.x,
          flight.endPos.y,
          flight.endPos.z,
          flight.endNearTarget.x,
          flight.endNearTarget.y,
          flight.endNearTarget.z,
          false
        )
      }
      controls.update(dt)
      return
    }

    // 漫游模式下支持 WASD / 方向键平滑行走（聚焦看画时按 WASD 自动退出聚焦继续漫步）
    if (cameraMode === 'walkthrough' && pressedKeys.current.size > 0) {
      const keys = pressedKeys.current
      const isFocused = Boolean(useExhibitStore.getState().focusedId)
      let moveF = 0
      let moveR = 0
      if (keys.has('KeyW') || (!isFocused && keys.has('ArrowUp'))) moveF += 1
      if (keys.has('KeyS') || (!isFocused && keys.has('ArrowDown'))) moveF -= 1
      if (keys.has('KeyD') || (!isFocused && keys.has('ArrowRight'))) moveR += 1
      if (keys.has('KeyA') || (!isFocused && keys.has('ArrowLeft'))) moveR -= 1

      if (moveF !== 0 || moveR !== 0) {
        if (isFocused) {
          useExhibitStore.getState().exitFocusMode()
        }
        const pos = new THREE.Vector3()
        const tgt = new THREE.Vector3()
        controls.getPosition(pos)
        controls.getTarget(tgt)

        const lookDir = tgt.clone().sub(pos)
        const forward = new THREE.Vector3(lookDir.x, 0, lookDir.z)
        if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1)
        forward.normalize()

        const right = new THREE.Vector3()
          .crossVectors(forward, THREE.Object3D.DEFAULT_UP)
          .normalize()
        const deltaMove = new THREE.Vector3()
          .addScaledVector(forward, moveF)
          .addScaledVector(right, moveR)
          .normalize()
          .multiplyScalar(2.6 * dt)

        const [nx, nz] = clampToWalkable(pos.x + deltaMove.x, pos.z + deltaMove.z)
        const normLook = lookDir.normalize()
        controls.smoothTime = 0.22
        void controls.setLookAt(
          nx,
          GALLERY.EYE_HEIGHT,
          nz,
          nx + normLook.x * EYE_ORBIT_DIST,
          GALLERY.EYE_HEIGHT + normLook.y * EYE_ORBIT_DIST,
          nz + normLook.z * EYE_ORBIT_DIST,
          true
        )
      }
    }

    controls.update(dt)
  })

  return null
}

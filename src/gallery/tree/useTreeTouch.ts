import { useRef, type PointerEvent } from 'react'
import type { TreeControl } from './TreeScene'

type Point = { x: number; y: number }
type StagePointer = PointerEvent<HTMLDivElement>
interface Options {
  control: TreeControl
  reading: boolean
  blocked: boolean
  rotate: (dx: number, dy: number) => void
  changeShape: (spread: boolean) => void
  pick: (id: string | null) => void
  step: (direction: number) => void
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

// The canvas is handled entirely by pointer events. Suppress the browser's
// native fling here so a quick swipe cannot swallow the next tap on the note.
// The note, album and editor stay outside this listener and scroll normally.
function bindStage(stage: HTMLDivElement | null) {
  if (!stage) return
  function preventFling(event: TouchEvent) {
    if (event.cancelable) event.preventDefault()
  }
  stage.addEventListener('touchstart', preventFling, { passive: false })
  return () => stage.removeEventListener('touchstart', preventFling)
}

// A two-finger gesture owns both touches until the last finger lifts. Neither
// release can become a click, even if the OS cancels one pointer on rotation.
export function useTreeTouch({ control, reading, blocked, rotate, changeShape, pick, step }: Options) {
  const gesture = useRef({
    points: new Map<number, Point>(), start: { x: 0, y: 0 },
    pair: false, separation: 0, moved: false,
  })

  function onPointerDown(e: StagePointer) {
    if (blocked || e.button !== 0) return
    const g = gesture.current
    const point = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    g.points.set(e.pointerId, point)
    control.dragging = true
    if (g.points.size === 1) {
      g.start = point
      g.pair = g.moved = false
    } else if (g.points.size === 2) {
      g.pair = true
      const [a, b] = g.points.values()
      g.separation = distance(a, b)
    }
  }

  function onPointerMove(e: StagePointer) {
    const g = gesture.current
    const last = g.points.get(e.pointerId)
    if (!last || blocked) return
    const point = { x: e.clientX, y: e.clientY }
    g.points.set(e.pointerId, point)
    if (g.pair) {
      if (g.points.size !== 2 || reading) return
      const [a, b] = g.points.values()
      const d = distance(a, b)
      if (Math.abs(d - g.separation) >= 28) {
        changeShape(d > g.separation)
        g.separation = d
      }
      return
    }
    if (!g.moved && distance(point, g.start) < (e.pointerType === 'touch' ? 10 : 5)) return
    g.moved = true
    if (!reading) rotate((point.x - last.x) / e.currentTarget.clientWidth, (point.y - last.y) / e.currentTarget.clientHeight)
  }

  function end(e: StagePointer) {
    const g = gesture.current
    if (!g.points.delete(e.pointerId)) return
    control.dragging = g.points.size > 0
    if (e.type !== 'pointerup' || g.pair || blocked) return
    const dx = e.clientX - g.start.x, dy = e.clientY - g.start.y
    if (reading && e.pointerType === 'touch') {
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) return step(dx < 0 ? 1 : -1)
      if (dy > 56 && dy > Math.abs(dx) * 1.3) return pick(null)
    }
    if (!g.moved && Math.hypot(dx, dy) <= (e.pointerType === 'touch' ? 10 : 6)) {
      pick(reading ? null : control.hit(e.clientX, e.clientY))
    }
  }

  return { ref: bindStage, onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end }
}

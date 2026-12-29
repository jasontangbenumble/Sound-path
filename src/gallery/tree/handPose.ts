import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

export type Point = Pick<NormalizedLandmark, 'x' | 'y'>
export type Pose = 'neutral' | 'pinch' | 'fist' | 'open'

/** Gesture thresholds are in palm lengths, independent of hand size and camera distance. */
export function classify(points: Point[], aspect: number, previous: Pose): Pose {
  const distance = (a: number, b: number) =>
    Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y)
  const span = Math.max(distance(5, 17), distance(0, 9), 0.001)
  // Finger tips compared to PIP joints relative to the wrist, independent of hand roll.
  const reach = [8, 12, 16, 20].map((tip) => distance(0, tip) / Math.max(distance(0, tip - 2), 0.001))
  const folded = reach.filter((r) => r < 1.04).length
  // A clenched fist may also bring finger tips together. Require the index
  // finger to reach outside the palm, or at least one uncurled finger.
  const touching = distance(4, 8) / span < (previous === 'pinch' ? 0.44 : 0.28)
  if (touching && (folded < 4 || distance(0, 8) > span * 1.13)) return 'pinch'
  if (folded >= 3 && reach.every((r) => r < 1.18) && distance(4, 5) < span * 0.8) return 'fist'
  if (reach.every((r) => r > 1.12) && distance(4, 5) > span * 0.45) return 'open'
  return 'neutral'
}

const palm = [0, 5, 9, 13, 17]

/** Debounce pose changes independently from the continuous wrist/palm motion. */
export class HandFilter {
  pose: Pose = 'neutral'
  private candidate: Pose = 'neutral'
  private since = 0
  private lastSeen = -Infinity
  private movingUntil = 0
  private poseSince = 0
  private x = 0
  private y = 0

  sample(points: Point[], aspect: number, time: number) {
    const elapsed = time - this.lastSeen
    const seen = points.length === 21
    let dx = 0
    let dy = 0
    if (seen) {
      const next = classify(points, aspect, this.pose)
      if (this.candidate !== next || elapsed > 850) {
        this.candidate = next
        this.since = time
      }
      if (time - this.since >= (next === 'pinch' || this.pose === 'pinch' ? 45 : 95)) {
        if (this.pose !== next) this.poseSince = time
        this.pose = next
      }

      // Mirrored X matches the preview. Never rotate on reacquisition or during a pinch.
      const x = 1 - palm.reduce((sum, i) => sum + points[i].x, 0) / palm.length
      const y = palm.reduce((sum, i) => sum + points[i].y, 0) / palm.length
      if (elapsed > 180 || next === 'pinch' || this.pose === 'pinch') {
        this.x = x
        this.y = y
      } else {
        const alpha = 1 - Math.exp(-elapsed / 75)
        dx = (x - this.x) * alpha
        dy = (y - this.y) * alpha
        if (Math.hypot(dx, dy) < 0.004) {
          dx = dy = 0
        } else {
          this.x += dx
          this.y += dy
          this.movingUntil = time + 210
        }
      }
      this.lastSeen = time
    } else if (elapsed >= 200) {
      this.pose = this.candidate = 'neutral'
    }

    const moving = time < this.movingUntil && this.pose !== 'pinch'
      && (this.pose === 'neutral' || time - this.poseSince > 450)
    const hint: Pose | 'waiting' | 'move' = !seen
      ? 'waiting'
      : moving ? 'move' : this.pose
    return { pose: this.pose, hint, dx, dy }
  }
}

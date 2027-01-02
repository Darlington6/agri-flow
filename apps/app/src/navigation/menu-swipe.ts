/**
 * When a finger's movement opens or closes the phone's menu. A swipe counts
 * once it has moved 10px and mostly sideways (twice as far across as up or
 * down), so scrolling a list never opens the menu by accident.
 */
const SLOP = 10

/**
 * A swipe to the right that starts in the left half of the screen. (The very
 * edge is also Android's back gesture, which the system takes first.)
 */
export function isOpeningSwipe(startX: number, dx: number, dy: number, screenWidth: number) {
  return startX <= screenWidth / 2 && dx > SLOP && Math.abs(dx) > 2 * Math.abs(dy)
}

/** A swipe to the left over the open menu. */
export function isClosingSwipe(dx: number, dy: number) {
  return dx < -SLOP && Math.abs(dx) > 2 * Math.abs(dy)
}

/** How open the menu is for a finger that has moved `dx` (0 shut, 1 open). */
export function openness(dx: number, width: number, from: 0 | 1) {
  return Math.min(1, Math.max(0, from + dx / width))
}

/** On letting go: a flick decides, otherwise whichever side of halfway it's on. */
export function settlesOpen(progress: number, velocityX: number) {
  if (velocityX > 0.3) return true
  if (velocityX < -0.3) return false
  return progress > 0.5
}

/** Geometry and settings of the floating camera window (all sizes in CSS pixels, viewport coordinates) */

export interface Size {
  w: number
  h: number
}
export interface Point {
  x: number
  y: number
}

/** First appearance: the window fits into 1/5 of the browser width and 1/5 of its height */
export const INITIAL_FRACTION = 0.2
export const MARGIN = 8
/** Three icons of the minimum size still fit into a row */
export const MIN_WIDTH = 72

/** How transparent the window is over the game, % */
export const TRANSPARENCY_OPTIONS = [20, 40, 60, 80] as const
export type Transparency = (typeof TRANSPARENCY_OPTIONS)[number]
export const DEFAULT_TRANSPARENCY: Transparency = 20

/** Saved value if it is one of the options; anything else — the default one */
export function parseTransparency(raw: string | null): Transparency {
  return TRANSPARENCY_OPTIONS.find((v) => String(v) === raw) ?? DEFAULT_TRANSPARENCY
}

/** Size of the given width with the camera proportions, not larger than the viewport */
export function fitSize(width: number, aspect: number, viewport: Size): Size {
  const max = Math.min(viewport.w - 2 * MARGIN, (viewport.h - 2 * MARGIN) * aspect)
  const w = Math.max(MIN_WIDTH, Math.min(width, max))
  return { w, h: w / aspect }
}

/** The camera proportions are kept, so only one side reaches 1/5 of the viewport */
export function initialSize(aspect: number, viewport: Size): Size {
  return fitSize(Math.min(viewport.w, viewport.h * aspect) * INITIAL_FRACTION, aspect, viewport)
}

/** Position that keeps the whole window inside the viewport */
export function clampPosition(pos: Point, size: Size, viewport: Size): Point {
  return {
    x: Math.max(0, Math.min(pos.x, viewport.w - size.w)),
    y: Math.max(0, Math.min(pos.y, viewport.h - size.h)),
  }
}

/** Bottom left corner */
export function initialPosition(size: Size, viewport: Size): Point {
  return clampPosition({ x: MARGIN, y: viewport.h - size.h - MARGIN }, size, viewport)
}

/**
 * Place chosen by the user. The position is a share (0..1) of the free space, so the window put into a corner
 * stays there on a turned phone or in another browser window. `width` null — the size was not changed.
 */
export interface WindowPlace extends Point {
  width: number | null
}

export function shareOf(pos: Point, size: Size, viewport: Size): Point {
  const share = (value: number, free: number) => (free > 0 ? Math.max(0, Math.min(1, value / free)) : 0)
  return { x: share(pos.x, viewport.w - size.w), y: share(pos.y, viewport.h - size.h) }
}

export function positionAt(share: Point, size: Size, viewport: Size): Point {
  return clampPosition({ x: share.x * (viewport.w - size.w), y: share.y * (viewport.h - size.h) }, size, viewport)
}

/** Saved place; anything invalid — null */
export function parseWindowPlace(raw: string | null): WindowPlace | null {
  try {
    const { x, y, width } = JSON.parse(raw ?? '')
    const isShare = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1
    if (!isShare(x) || !isShare(y)) return null
    return { x, y, width: typeof width === 'number' && width > 0 ? width : null }
  } catch {
    return null
  }
}

/** At least a part of the window covers the other rectangle; touching edges do not count */
export function overlaps(pos: Point, size: Size, rect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>): boolean {
  return pos.x < rect.right && pos.x + size.w > rect.left && pos.y < rect.bottom && pos.y + size.h > rect.top
}

// Pinch to zoom: how far a picture or a grid is enlarged. Pure rules, so they are tested without a screen.

export const ZOOM_MIN = 0.6
export const ZOOM_MAX = 2.5
export const ZOOM_STEP = 1.25

export function clampZoom(value: number, min = ZOOM_MIN, max = ZOOM_MAX): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(max, Math.max(min, value))
}

/** The zoom after the fingers let go: the zoom before, times how far the fingers moved apart, kept in range. */
export function settleZoom(before: number, pinchScale: number, min = ZOOM_MIN, max = ZOOM_MAX): number {
  if (!(pinchScale > 0)) return clampZoom(before, min, max)
  // two decimals are plenty and keep the saved value tidy
  return Math.round(clampZoom(before * pinchScale, min, max) * 100) / 100
}

/** One button press in or out. */
export function stepZoom(value: number, direction: 1 | -1, min = ZOOM_MIN, max = ZOOM_MAX): number {
  return Math.round(clampZoom(direction === 1 ? value * ZOOM_STEP : value / ZOOM_STEP, min, max) * 100) / 100
}

/** The live scale while the fingers are still down, kept so the picture never goes beyond the limits. */
export function liveScale(before: number, pinchScale: number, min = ZOOM_MIN, max = ZOOM_MAX): number {
  const target = clampZoom(before * pinchScale, min, max)
  return target / before
}

/** a size at this zoom, whole pixels */
export const zoomed = (px: number, zoom: number) => Math.round(px * zoom)

export const percent = (zoom: number) => `${Math.round(zoom * 100)}%`

/** saved text -> zoom (anything odd means 100 %) */
export function parseZoom(raw: string | null): number {
  const n = raw === null ? NaN : Number(raw)
  return Number.isFinite(n) && n > 0 ? clampZoom(n) : 1
}

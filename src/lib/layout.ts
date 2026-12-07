// How a page is laid out for the width of the screen, and where the floating dock sits. Pure, so every rule is a test.
// Same numbers as the design mock (other/design-v4/App-Polish-Mock.html, sections 1, 2 and 6).

import { COMPACT_WIDTH, WIDE_WIDTH } from '@/lib/theme/tokens'

export type SizeClass = 'compact' | 'regular' | 'wide'

/** Narrow phones tighten up; from 600 wide (a big phone turned sideways, a tablet) the dock becomes a side rail. */
export function sizeClass(width: number): SizeClass {
  if (width < COMPACT_WIDTH) return 'compact'
  return width >= WIDE_WIDTH ? 'wide' : 'regular'
}

/** The space at the left and right of a page. */
export function gutter(size: SizeClass): number {
  return size === 'compact' ? 12 : size === 'wide' ? 24 : 16
}

/** Pages never get wider than this, so a tablet does not stretch a form across the whole screen. */
export const CONTENT_MAX_WIDTH = 720

export const DOCK = {
  height: 62,
  /** the gap between the dock and the phone's own bar (or the bottom edge) */
  lift: 10,
  /** the gap between the dock and the screen's sides */
  side: 12,
  sideCompact: 8,
  item: 44,
  itemCompact: 42,
  /** the open tab, with its name, is at most this wide */
  openMax: 112,
  /** inside the dock: border 1 + padding */
  pad: 9,
  padCompact: 6,
  /** the side rail on wide screens */
  rail: 76,
  railMargin: 14,
  /** how far the page fade reaches above the dock */
  fade: 48,
  /** room left between the last thing on a page and the dock */
  breathing: 16,
} as const

export interface DockGeometry {
  size: SizeClass
  /** a side rail instead of a floating dock */
  rail: boolean
  /** the dock's distance from the bottom of the screen (floating dock only) */
  bottom: number
  /** the dock's left and right distance from the screen's sides (floating dock only) */
  side: number
  /** width of a closed tab and of the open one (floating dock only) */
  item: number
  openWidth: number
  /** space a page must keep free at its bottom (dock + breathing), or at its left (rail) */
  clearBottom: number
  clearLeft: number
  /** height of the fade behind the dock */
  fade: number
}

/** Where the dock goes. `bottomInset` is the phone's own bar: about 48 with three buttons, a thin line with gestures. */
export function dockGeometry(width: number, bottomInset: number, tabCount: number): DockGeometry {
  const size = sizeClass(width)
  if (size === 'wide') {
    return { size, rail: true, bottom: 0, side: 0, item: 60, openWidth: 60, clearBottom: bottomInset, clearLeft: DOCK.railMargin + DOCK.rail + 16, fade: 0 }
  }
  const compact = size === 'compact'
  const side = compact ? DOCK.sideCompact : DOCK.side
  const item = compact ? DOCK.itemCompact : DOCK.item
  const pad = compact ? DOCK.padCompact : DOCK.pad
  const inner = width - 2 * side - 2 * (pad + 1)
  const openWidth = Math.min(DOCK.openMax, inner - (tabCount - 1) * item)
  const bottom = bottomInset + DOCK.lift
  const top = bottom + DOCK.height
  return { size, rail: false, bottom, side, item, openWidth, clearBottom: top + DOCK.breathing, clearLeft: 0, fade: top + DOCK.fade }
}

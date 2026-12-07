import { createContext, useContext } from 'react'

// How much room the floating dock takes at the bottom (or the side rail at the left) of the tab pages. The tab layout
// provides it; a page reads it to keep its last row and its round "+" button clear of the dock. Pages outside the
// tabs get zero.
export interface DockSpaceValue {
  /** distance from the screen's bottom edge to the top of the dock, plus a little air */
  clearBottom: number
  /** distance from the screen's left edge to the right of the side rail, plus a little air */
  clearLeft: number
}

export const NO_DOCK: DockSpaceValue = { clearBottom: 0, clearLeft: 0 }

export const DockSpaceContext = createContext<DockSpaceValue>(NO_DOCK)

export const useDockSpace = (): DockSpaceValue => useContext(DockSpaceContext)

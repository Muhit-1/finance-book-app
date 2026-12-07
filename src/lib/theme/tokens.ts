// The names every screen uses for colour. A theme is a set of values for these names and nothing else: screens never
// write a colour themselves (a test scans the source for that). Same names as the web's CSS tokens
// (finance-books-web/src/index.css), so a theme can be shared later.
export interface Palette {
  paper: string
  card: string
  line: string
  ink: string
  inkSoft: string
  stamp: string
  stampSoft: string
  onStamp: string
  green: string
  greenSoft: string
  rust: string
  rustSoft: string
  brass: string
  brassRow: string
  // the dimmed layer behind a sheet that slides up
  scrim: string
  // the message bar at the bottom ("Deleted. Undo"): its background, its text and its action word
  snack: string
  onSnack: string
  snackAction: string
  // the floating menu: its surface, its edge, the open tab's fill and the open tab's icon and name
  dock: string
  dockLine: string
  dockOn: string
  dockFg: string
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const
// ---- The rulebook (see other/design-v4/App-Polish-Mock.html, section 7). Screens use these names and nothing else:
// a test (rulebook.test.ts) fails on a font size or corner written as a number in a screen.

/** Corner sizes. A button or a field is "control"; cards and groups "card"; a panel that rises "sheet"; the floating menu "dock". */
export const radii = { check: 6, control: 10, card: 12, sheet: 16, dock: 24, round: 999 } as const
/** The corner of a button, a field or a chip (older name, kept). */
export const radius = radii.control

/** The five text sizes. Size and line height in dp, before the person's own text-size choice. */
export const type = {
  display: { size: 30, line: 38, weight: '500' },
  title: { size: 24, line: 30, weight: '700' },
  heading: { size: 17, line: 24, weight: '700' },
  body: { size: 15, line: 22, weight: '400' },
  label: { size: 13, line: 18, weight: '500' },
  small: { size: 12, line: 16, weight: '400' },
} as const
export type TypeName = keyof typeof type

/** Icon sizes: small (arrows, pills), default (lists, fields), menu (dock, headers), large (start page, empty pages). */
export const iconSize = { sm: 16, md: 20, lg: 22, xl: 24 } as const
/** Line width of every icon. */
export const ICON_STROKE = 1.75

/** Screen widths (dp): below COMPACT the layout tightens, from WIDE the dock becomes a side rail and pages use two columns. */
export const COMPACT_WIDTH = 340
export const WIDE_WIDTH = 600
export const MIN_TOUCH = 48

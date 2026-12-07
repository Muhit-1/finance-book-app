// The look of the app, in one place. Screens import from '@/lib/theme' only: `usePalette()` for colours, `space`,
// `radius`, `MIN_TOUCH` for sizes. To change the look edit a file in `themes/`; to add a theme add one.
import { terracotta as defaultTheme } from './themes/terracotta'
export { COMPACT_WIDTH, ICON_STROKE, iconSize, MIN_TOUCH, radii, radius, space, type, WIDE_WIDTH, type TypeName } from './tokens'
export type { Palette } from './tokens'
export { ALL_FAMILIES, fontFor, MONO, SANS } from './fonts'
export { THEMES, themeByKey, DEFAULT_THEME, type ThemeDef } from './themes'
export { DEFAULT_PREFS, paletteFor, parsePrefs, resolveScheme, serializePrefs, TEXT_SCALE, type TextSize, type ThemeMode, type ThemePrefs } from './prefs'
export { ThemeProvider, usePalette, useTheme } from './ThemeProvider'

// The two palettes of the default theme.
export const lightPalette = defaultTheme.light
export const darkPalette = defaultTheme.dark

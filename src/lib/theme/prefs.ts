// What the person chose for the look of the app: a theme, light / dark / the phone's setting, and a text size.
// Pure, so every rule is a test. Kept on this phone only (see ThemeProvider).

import { DEFAULT_THEME, themeByKey } from './themes'
import type { Palette } from './tokens'

export type ThemeMode = 'auto' | 'light' | 'dark'
export type TextSize = 'normal' | 'large' | 'largest'

export interface ThemePrefs {
  theme: string
  mode: ThemeMode
  textSize: TextSize
}

// A new install starts light. "Phone setting" and Dark are one tap away in More → Appearance.
export const DEFAULT_PREFS: ThemePrefs = { theme: DEFAULT_THEME, mode: 'light', textSize: 'normal' }

// Text grows at most 30% here, on top of the phone's own setting (which the text component caps at 160%).
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.15, largest: 1.3 }

const MODES: ThemeMode[] = ['auto', 'light', 'dark']
const SIZES: TextSize[] = ['normal', 'large', 'largest']

/** What was saved (a JSON text) → prefs; anything odd falls back to the default for that part. */
export function parsePrefs(raw: string | null | undefined): ThemePrefs {
  if (!raw) return DEFAULT_PREFS
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof ThemePrefs, unknown>>
    return {
      theme: typeof data.theme === 'string' ? themeByKey(data.theme).key : DEFAULT_PREFS.theme,
      mode: MODES.includes(data.mode as ThemeMode) ? (data.mode as ThemeMode) : DEFAULT_PREFS.mode,
      textSize: SIZES.includes(data.textSize as TextSize) ? (data.textSize as TextSize) : DEFAULT_PREFS.textSize,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export const serializePrefs = (prefs: ThemePrefs): string => JSON.stringify(prefs)

/** Light or dark: the chosen one, or the phone's when the choice is "auto". */
export function resolveScheme(mode: ThemeMode, system: string | null | undefined): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode
  return system === 'dark' ? 'dark' : 'light'
}

export function paletteFor(prefs: ThemePrefs, system: string | null | undefined): Palette {
  return themeByKey(prefs.theme)[resolveScheme(prefs.mode, system)]
}

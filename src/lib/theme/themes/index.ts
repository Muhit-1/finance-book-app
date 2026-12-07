import type { Palette } from '../tokens'
import { olive } from './olive'
import { slate } from './slate'
import { terracotta } from './terracotta'

// A theme: a name and two palettes. To add one, copy a file in this folder, change the values and add it to THEMES.
export interface ThemeDef {
  key: string
  name: string
  description: string
  light: Palette
  dark: Palette
}

// Terracotta is the default (first in the list).
export const THEMES: ThemeDef[] = [terracotta, slate, olive]
export const DEFAULT_THEME = terracotta.key

export function themeByKey(key: string | null | undefined): ThemeDef {
  return THEMES.find((t) => t.key === key) ?? terracotta
}

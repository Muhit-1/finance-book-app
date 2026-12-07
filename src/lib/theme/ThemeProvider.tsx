import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Appearance, useColorScheme } from 'react-native'
import { DEFAULT_PREFS, paletteFor, parsePrefs, resolveScheme, serializePrefs, TEXT_SCALE, type TextSize, type ThemeMode, type ThemePrefs } from './prefs'
import type { Palette } from './tokens'

const KEY = 'books_theme_v1'

interface ThemeValue {
  prefs: ThemePrefs
  palette: Palette
  scheme: 'light' | 'dark'
  textScale: number
  setTheme: (key: string) => void
  setMode: (mode: ThemeMode) => void
  setTextSize: (size: TextSize) => void
}

const Ctx = createContext<ThemeValue | null>(null)

// The look of the app. Wraps everything; every screen reads its colours through usePalette().
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [prefs, setPrefs] = useState<ThemePrefs>(DEFAULT_PREFS)

  useEffect(() => {
    let alive = true
    void AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (alive) setPrefs(parsePrefs(raw))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  // The phone's bars follow the app's look, not the phone's: a light page on a phone set to dark would otherwise get
  // light icons in the status bar and the three buttons on a light page, which cannot be seen.
  useEffect(() => {
    try {
      Appearance.setColorScheme(prefs.mode === 'auto' ? 'unspecified' : prefs.mode)
    } catch {
      // a platform without it keeps the phone's own setting
    }
  }, [prefs.mode])

  const change = useCallback((patch: Partial<ThemePrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      void AsyncStorage.setItem(KEY, serializePrefs(next)).catch(() => undefined)
      return next
    })
  }, [])

  const value = useMemo<ThemeValue>(
    () => ({
      prefs,
      palette: paletteFor(prefs, system),
      scheme: resolveScheme(prefs.mode, system),
      textScale: TEXT_SCALE[prefs.textSize],
      setTheme: (theme) => change({ theme }),
      setMode: (mode) => change({ mode }),
      setTextSize: (textSize) => change({ textSize }),
    }),
    [prefs, system, change],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** The colours for this screen, in the theme and mode the person chose. */
export function usePalette(): Palette {
  const system = useColorScheme()
  const value = useContext(Ctx)
  return value ? value.palette : paletteFor(DEFAULT_PREFS, system)
}

/** The choices themselves (for the Appearance screen) and the text scale. */
export function useTheme(): ThemeValue {
  const system = useColorScheme()
  const value = useContext(Ctx)
  if (value) return value
  return {
    prefs: DEFAULT_PREFS,
    palette: paletteFor(DEFAULT_PREFS, system),
    scheme: resolveScheme(DEFAULT_PREFS.mode, system),
    textScale: 1,
    setTheme: () => undefined,
    setMode: () => undefined,
    setTextSize: () => undefined,
  }
}

import { contrast } from '../contrast'
import { DEFAULT_PREFS, paletteFor, parsePrefs, resolveScheme, serializePrefs, TEXT_SCALE } from './prefs'
import { THEMES, themeByKey } from './themes'
import type { Palette } from './tokens'

// Text must be readable for people with weaker sight: at least 4.5 to 1 against what it sits on (WCAG AA), in EVERY
// theme, light and dark. A new theme cannot ship unreadable: add it to THEMES and this test checks it.
const PAIRS: { text: keyof Palette; on: keyof Palette; what: string }[] = [
  { text: 'ink', on: 'paper', what: 'body text on the page' },
  { text: 'ink', on: 'card', what: 'body text on a card' },
  { text: 'inkSoft', on: 'paper', what: 'quiet text on the page' },
  { text: 'inkSoft', on: 'card', what: 'quiet text on a card' },
  { text: 'onStamp', on: 'stamp', what: 'text on a button' },
  { text: 'stamp', on: 'card', what: 'accent text on a card' },
  { text: 'stamp', on: 'paper', what: 'accent text on the page' },
  { text: 'stamp', on: 'stampSoft', what: 'accent text on its tint' },
  { text: 'ink', on: 'stampSoft', what: 'body text on a chosen row' },
  { text: 'rust', on: 'card', what: 'red amounts and errors on a card' },
  { text: 'rust', on: 'paper', what: 'red errors on the page' },
  { text: 'rust', on: 'rustSoft', what: 'red text on its tint' },
  { text: 'green', on: 'card', what: 'green amounts on a card' },
  { text: 'green', on: 'greenSoft', what: 'green text on its tint' },
  { text: 'brass', on: 'card', what: 'gold text on a card' },
  { text: 'brass', on: 'brassRow', what: 'gold text on a locked row' },
  { text: 'ink', on: 'brassRow', what: 'body text on a locked row' },
  { text: 'onSnack', on: 'snack', what: 'text in the message bar' },
  { text: 'snackAction', on: 'snack', what: 'Undo in the message bar' },
  { text: 'inkSoft', on: 'dock', what: 'closed tabs in the dock' },
  { text: 'dockFg', on: 'dockOn', what: 'the open tab in the dock' },
]

describe.each(THEMES.flatMap((theme) => (['light', 'dark'] as const).map((mode) => [`${theme.name} ${mode}`, theme[mode]] as const)))('%s colours', (_name, palette) => {
  it.each(PAIRS)('$what is readable', ({ text, on }) => {
    expect(contrast(palette[text], palette[on])).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the list of themes', () => {
  it('has unique keys, names and every colour of the palette in both modes', () => {
    expect(new Set(THEMES.map((t) => t.key)).size).toBe(THEMES.length)
    const names = Object.keys(THEMES[0].light).sort()
    for (const theme of THEMES) {
      expect(theme.name.length).toBeGreaterThan(0)
      expect(Object.keys(theme.light).sort()).toEqual(names)
      expect(Object.keys(theme.dark).sort()).toEqual(names)
      for (const value of [...Object.values(theme.light), ...Object.values(theme.dark)]) expect(typeof value).toBe('string')
    }
  })
  it('an unknown key is the default theme', () => {
    expect(themeByKey('nope').key).toBe(DEFAULT_PREFS.theme)
    expect(themeByKey(undefined).key).toBe(DEFAULT_PREFS.theme)
    expect(themeByKey('olive').key).toBe('olive')
  })
})

describe('prefs', () => {
  it('starts as the default theme, light, normal text', () => {
    expect(parsePrefs(null)).toEqual({ theme: 'terracotta', mode: 'light', textSize: 'normal' })
    expect(parsePrefs('')).toEqual(DEFAULT_PREFS)
  })
  it('round-trips a choice', () => {
    const prefs = { theme: 'slate', mode: 'dark', textSize: 'large' } as const
    expect(parsePrefs(serializePrefs(prefs))).toEqual(prefs)
  })
  it('ignores what it does not know, part by part', () => {
    expect(parsePrefs('{not json')).toEqual(DEFAULT_PREFS)
    expect(parsePrefs(JSON.stringify({ theme: 'gone', mode: 'sepia', textSize: 'huge' }))).toEqual(DEFAULT_PREFS)
    expect(parsePrefs(JSON.stringify({ theme: 'olive', mode: 'sepia', textSize: 'large' }))).toEqual({ theme: 'olive', mode: 'light', textSize: 'large' })
  })
  it('"auto" follows the phone; a chosen mode does not', () => {
    expect(resolveScheme('auto', 'dark')).toBe('dark')
    expect(resolveScheme('auto', 'light')).toBe('light')
    expect(resolveScheme('auto', null)).toBe('light')
    expect(resolveScheme('light', 'dark')).toBe('light')
    expect(resolveScheme('dark', 'light')).toBe('dark')
  })
  it('gives the palette of the chosen theme and mode', () => {
    expect(paletteFor({ theme: 'olive', mode: 'dark', textSize: 'normal' }, 'light')).toBe(themeByKey('olive').dark)
    expect(paletteFor({ theme: 'slate', mode: 'auto', textSize: 'normal' }, 'dark')).toBe(themeByKey('slate').dark)
  })
  it('text grows by steps and never more than 30%', () => {
    expect(TEXT_SCALE).toEqual({ normal: 1, large: 1.15, largest: 1.3 })
  })
})

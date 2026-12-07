// The two typefaces of Finance Books, the same as the website (finance-books-web/src/index.css): IBM Plex Sans for
// words and IBM Plex Mono for figures (amounts, dates in a column). Pure names here; the files are loaded in fonts-load.ts.
//
// On Android a custom font has one family name per weight, so a screen never writes `fontWeight` against these: the Text
// component turns the weight it is given into the right family (fontFor). A weight not in the list falls to the nearest.

export const SANS = {
  regular: 'IBMPlexSans_400Regular',
  medium: 'IBMPlexSans_500Medium',
  semibold: 'IBMPlexSans_600SemiBold',
  bold: 'IBMPlexSans_700Bold',
} as const

export const MONO = {
  regular: 'IBMPlexMono_400Regular',
  medium: 'IBMPlexMono_500Medium',
} as const

/** The family for a CSS-style weight ('400', '700', 'bold', 600 ...). `mono` picks the figures face. */
export function fontFor(weight: string | number | undefined, mono = false): string {
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight === undefined ? 400 : Number(weight)
  if (mono) return w >= 500 ? MONO.medium : MONO.regular
  if (!Number.isFinite(w) || w < 450) return SANS.regular
  if (w < 550) return SANS.medium
  if (w < 650) return SANS.semibold
  return SANS.bold
}

/** Every family name that fontFor can give (the loader must provide all of them). */
export const ALL_FAMILIES: string[] = [...Object.values(SANS), ...Object.values(MONO)]

import { ALL_FAMILIES, fontFor, MONO, SANS } from './fonts'
import { FONT_FILES } from './fonts-load'

describe('fonts', () => {
  it('maps a weight to the nearest IBM Plex Sans', () => {
    expect(fontFor(undefined)).toBe(SANS.regular)
    expect(fontFor('400')).toBe(SANS.regular)
    expect(fontFor('300')).toBe(SANS.regular)
    expect(fontFor('500')).toBe(SANS.medium)
    expect(fontFor('600')).toBe(SANS.semibold)
    expect(fontFor('700')).toBe(SANS.bold)
    expect(fontFor('bold')).toBe(SANS.bold)
    expect(fontFor('800')).toBe(SANS.bold)
    expect(fontFor('900')).toBe(SANS.bold)
    expect(fontFor('oddity')).toBe(SANS.regular)
  })

  it('figures use IBM Plex Mono, regular or medium', () => {
    expect(fontFor('400', true)).toBe(MONO.regular)
    expect(fontFor('600', true)).toBe(MONO.medium)
    expect(fontFor('700', true)).toBe(MONO.medium)
  })

  it('has a file for every family the app can ask for', () => {
    for (const family of ALL_FAMILIES) expect(FONT_FILES[family]).toBeDefined()
    expect(Object.keys(FONT_FILES).sort()).toEqual([...ALL_FAMILIES].sort())
  })
})

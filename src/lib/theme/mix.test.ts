import { mixHex } from './mix'

describe('mixHex', () => {
  it('goes from the first colour to the second', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixHex('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
  it('keeps an accent wash close to the card colour', () => {
    expect(mixHex('#ffffff', '#ddf3ea', 0.5)).toBe('#eef9f5')
  })
})

import { clampZoom, liveScale, parseZoom, percent, settleZoom, stepZoom, ZOOM_MAX, ZOOM_MIN, zoomed } from './zoom'

describe('zoom rules', () => {
  it('keeps the zoom between the limits and ignores rubbish', () => {
    expect(clampZoom(10)).toBe(ZOOM_MAX)
    expect(clampZoom(0.01)).toBe(ZOOM_MIN)
    expect(clampZoom(NaN)).toBe(1)
    expect(clampZoom(1.3)).toBe(1.3)
  })

  it('multiplies the zoom by how far the fingers moved', () => {
    expect(settleZoom(1, 1.5)).toBe(1.5)
    expect(settleZoom(1.5, 0.5)).toBe(0.75)
    expect(settleZoom(2, 3)).toBe(ZOOM_MAX)
    expect(settleZoom(1, 0.1)).toBe(ZOOM_MIN)
  })

  it('a pinch with no movement or a broken value changes nothing', () => {
    expect(settleZoom(1.4, 1)).toBe(1.4)
    expect(settleZoom(1.4, 0)).toBe(1.4)
    expect(settleZoom(1.4, NaN)).toBe(1.4)
  })

  it('steps in and out, never past the limits', () => {
    expect(stepZoom(1, 1)).toBe(1.25)
    expect(stepZoom(1, -1)).toBe(0.8)
    expect(stepZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX)
    expect(stepZoom(ZOOM_MIN, -1)).toBe(ZOOM_MIN)
  })

  it('the live picture stops growing at the limit while the fingers keep spreading', () => {
    expect(liveScale(1, 1.2)).toBeCloseTo(1.2)
    expect(liveScale(2, 2)).toBeCloseTo(ZOOM_MAX / 2)
    expect(liveScale(1, 0.1)).toBeCloseTo(ZOOM_MIN)
  })

  it('sizes in whole pixels and the percent label', () => {
    expect(zoomed(130, 1.25)).toBe(163)
    expect(zoomed(44, 0.6)).toBe(26)
    expect(percent(1.25)).toBe('125%')
  })

  it('reads a saved zoom back', () => {
    expect(parseZoom('1.5')).toBe(1.5)
    expect(parseZoom(null)).toBe(1)
    expect(parseZoom('abc')).toBe(1)
    expect(parseZoom('-3')).toBe(1)
    expect(parseZoom('99')).toBe(ZOOM_MAX)
  })
})

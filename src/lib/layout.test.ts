import { dockGeometry, DOCK, gutter, sizeClass } from './layout'

describe('sizeClass', () => {
  it('splits the widths at 340 and 600', () => {
    expect(sizeClass(320)).toBe('compact')
    expect(sizeClass(339)).toBe('compact')
    expect(sizeClass(340)).toBe('regular')
    expect(sizeClass(412)).toBe('regular')
    expect(sizeClass(599)).toBe('regular')
    expect(sizeClass(600)).toBe('wide')
    expect(sizeClass(880)).toBe('wide')
  })
  it('gives narrow phones less side space and wide screens more', () => {
    expect([gutter('compact'), gutter('regular'), gutter('wide')]).toEqual([12, 16, 24])
  })
})

describe('dockGeometry', () => {
  it('floats 10 above the phone bar and keeps the page clear of it (three-button phone, 360 wide)', () => {
    const g = dockGeometry(360, 48, 5)
    expect(g.rail).toBe(false)
    expect(g.bottom).toBe(58)
    expect(g.side).toBe(12)
    expect(g.clearBottom).toBe(58 + DOCK.height + DOCK.breathing)
    expect(g.fade).toBe(58 + DOCK.height + DOCK.fade)
  })
  it('sits lower when the phone uses gestures (almost no bottom bar)', () => {
    const g = dockGeometry(360, 20, 5)
    expect(g.bottom).toBe(30)
    expect(g.clearBottom).toBeLessThan(dockGeometry(360, 48, 5).clearBottom)
  })
  it('fits the open tab and four closed ones inside the dock at every phone width', () => {
    for (const width of [320, 340, 360, 393, 412, 480, 599]) {
      const g = dockGeometry(width, 48, 5)
      const pad = g.size === 'compact' ? DOCK.padCompact : DOCK.pad
      const inner = width - 2 * g.side - 2 * (pad + 1)
      expect(g.openWidth + 4 * g.item).toBeLessThanOrEqual(inner)
      // room for the icon, the name and a little air
      expect(g.openWidth).toBeGreaterThanOrEqual(96)
      expect(g.openWidth).toBeLessThanOrEqual(DOCK.openMax)
    }
  })
  it('turns into a side rail on wide screens and moves the page over', () => {
    const g = dockGeometry(880, 0, 5)
    expect(g.rail).toBe(true)
    expect(g.clearLeft).toBe(DOCK.railMargin + DOCK.rail + 16)
    expect(g.fade).toBe(0)
  })
  it('narrow phones get closer sides and smaller closed tabs', () => {
    expect(dockGeometry(320, 48, 5).side).toBe(8)
    expect(dockGeometry(320, 48, 5).item).toBe(42)
  })
})

import { initials } from './initials'

describe('initials', () => {
  it('takes two letters of a business or person', () => {
    expect(initials('Linen Shop')).toBe('LS')
    expect(initials('Vantage')).toBe('VA')
    expect(initials('  Trail  Gear Co ')).toBe('TG')
  })
})

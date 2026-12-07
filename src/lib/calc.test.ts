import { CALC_CASES } from './calc-cases'
import { appendCalculationToMemo, boxKey, CalcError, computeAmount, describeCalculation, initialBoxCount, parseBox, previewAmount } from './calc'

// The API and the web test the same table, so the phone's preview and the saved amount agree.
describe('computeAmount (shared cases with the API and the web)', () => {
  it.each(CALC_CASES)('$name', ({ type, inputs, expected }) => {
    if (typeof expected === 'string') {
      expect(() => computeAmount(type, inputs)).toThrow(CalcError)
      expect(() => computeAmount(type, inputs)).toThrow(expected)
    } else {
      expect(computeAmount(type, inputs)).toBe(expected)
    }
  })
})

describe('boxes', () => {
  it('names the boxes by translation key, numbering the list types', () => {
    expect([boxKey('MULTIPLY', 0).key, boxKey('MULTIPLY', 1).key]).toEqual(['calc.quantity', 'calc.unitPrice'])
    expect([boxKey('RATE_MONTHS', 0).key, boxKey('RATE_MONTHS', 1).key]).toEqual(['calc.monthlyRate', 'calc.months'])
    expect([boxKey('SPLIT', 0).key, boxKey('SPLIT', 1).key]).toEqual(['calc.total', 'calc.people'])
    expect([boxKey('PERCENT', 0).key, boxKey('PERCENT', 1).key]).toEqual(['calc.percent', 'calc.ofNumber'])
    expect(boxKey('SUM', 5)).toEqual({ key: 'calc.number', n: 6 })
    expect(boxKey('AVERAGE', 2)).toEqual({ key: 'calc.number', n: 3 })
  })

  it('starts with one box for a fixed amount and two for the rest', () => {
    expect(initialBoxCount('FIXED')).toBe(1)
    expect(initialBoxCount('SUM')).toBe(2)
    expect(initialBoxCount('PERCENT')).toBe(2)
  })

  it('reads typed text, allowing thousands commas', () => {
    expect(parseBox('1,000')).toBe(1000)
    expect(parseBox(' 2.5 ')).toBe(2.5)
    expect(parseBox('')).toBeNull()
    expect(parseBox('abc')).toBeNull()
    expect(parseBox('1+2')).toBeNull()
  })
})

describe('describeCalculation', () => {
  it('writes the sum the way a person would', () => {
    expect(describeCalculation('MULTIPLY', [1000, 5])).toBe('1,000 × 5')
    expect(describeCalculation('SUM', [580, 200, 988])).toBe('580 + 200 + 988')
    expect(describeCalculation('SPLIT', [9000, 3])).toBe('9,000 ÷ 3')
    expect(describeCalculation('PERCENT', [12.5, 250])).toBe('12.5% of 250')
    expect(describeCalculation('RATE_MONTHS', [1000, 2.5])).toBe('1,000 × 2.5 months')
  })
})

describe('previewAmount', () => {
  it('is calm while a box is empty and red for a real problem', () => {
    expect(previewAmount('MULTIPLY', ['1000', ''])).toMatchObject({ amount: null, error: 'fill_boxes', incomplete: true })
    expect(previewAmount('MULTIPLY', ['1000', 'x'])).toMatchObject({ error: 'not_number', incomplete: false })
    expect(previewAmount('SPLIT', ['100', '0'])).toMatchObject({ error: 'zero_people', incomplete: false })
  })

  it('gives the amount and the calculation when the boxes are good', () => {
    expect(previewAmount('MULTIPLY', ['1,000', '5'])).toEqual({ amount: 5000, calculation: '1,000 × 5', error: null, incomplete: false })
  })
})

describe('appendCalculationToMemo', () => {
  it('adds the calculation once, and says when it does not fit', () => {
    expect(appendCalculationToMemo('Rent', '7,500 × 5')).toBe('Rent · 7,500 × 5')
    expect(appendCalculationToMemo('Rent · 7,500 × 5', '7,500 × 5')).toBe('Rent · 7,500 × 5')
    expect(appendCalculationToMemo('', '2 × 3')).toBe('2 × 3')
    expect(appendCalculationToMemo('x'.repeat(995), '1,000 × 5')).toBeNull()
  })
})

import { formatAmount } from './format'

// The "Amount type" choice on the entry form: the live preview of what the server will save. The server
// recomputes every non-FIXED amount from the same boxes (finance-books-api/src/common/calc.ts) with the same maths,
// rounding and messages (both are tested against one shared table of cases, calc-cases.ts), so what is shown here
// is what gets stored. No formula text is ever parsed: a fixed set of types, each with fixed arithmetic.
export const AMOUNT_TYPES = ['FIXED', 'SUM', 'MULTIPLY', 'RATE_MONTHS', 'SPLIT', 'PERCENT', 'AVERAGE'] as const
export type AmountType = (typeof AMOUNT_TYPES)[number]

export const MAX_AMOUNT_INPUTS = 10
// The form offers up to 6 boxes for the list types; the server accepts up to 10.
export const MAX_LIST_BOXES = 6
export const MAX_INPUT_ABS = 1_000_000_000
export const MAX_AMOUNT = 9_999_999_999

// `code` is for the screen (it is translated); `message` is the server's English sentence the tests compare.
export type CalcCode = 'fill_boxes' | 'too_many' | 'not_number' | 'input_too_big' | 'fixed_one' | 'list_two' | 'two_boxes' | 'unknown_type' | 'zero_people' | 'positive' | 'too_big'

export class CalcError extends Error {
  constructor(
    readonly code: CalcCode,
    message: string,
  ) {
    super(message)
    this.name = 'CalcError'
  }
}

export function isAmountType(value: unknown): value is AmountType {
  return typeof value === 'string' && (AMOUNT_TYPES as readonly string[]).includes(value)
}

export function isListType(type: AmountType): boolean {
  return type === 'SUM' || type === 'AVERAGE'
}

/** how many boxes a type starts with */
export function initialBoxCount(type: AmountType): number {
  return type === 'FIXED' ? 1 : 2
}

/** the name of a box: a translation key when the type has named boxes, else a numbered one */
export function boxKey(type: AmountType, index: number): { key: string; n?: number } {
  if (isListType(type)) return { key: 'calc.number', n: index + 1 }
  const named: Partial<Record<AmountType, [string, string]>> = {
    MULTIPLY: ['calc.quantity', 'calc.unitPrice'],
    RATE_MONTHS: ['calc.monthlyRate', 'calc.months'],
    SPLIT: ['calc.total', 'calc.people'],
    PERCENT: ['calc.percent', 'calc.ofNumber'],
  }
  const key = named[type]?.[index]
  return key ? { key } : { key: 'calc.number', n: index + 1 }
}

// Whole-cent rounding, half up (see roundToCents in the API's calc.ts).
function roundToCents(value: number): number {
  if (!Number.isFinite(value)) return value
  const clean = String(Number(value.toPrecision(12)))
  if (clean.includes('e')) return Math.round(value * 100) / 100
  return Math.round(Number(`${clean}e2`)) / 100
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

function assertInputs(type: AmountType, inputs: unknown): number[] {
  if (!Array.isArray(inputs) || inputs.length === 0) throw new CalcError('fill_boxes', 'Fill in the boxes to calculate the amount.')
  if (inputs.length > MAX_AMOUNT_INPUTS) throw new CalcError('too_many', `Use at most ${MAX_AMOUNT_INPUTS} numbers.`)
  for (const value of inputs) {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new CalcError('not_number', 'Every box must be a number.')
    if (Math.abs(value) > MAX_INPUT_ABS) throw new CalcError('input_too_big', 'One of the numbers is too big.')
  }
  const count = inputs.length
  if (type === 'FIXED' && count !== 1) throw new CalcError('fixed_one', 'A fixed amount has one number.')
  if (isListType(type) && count < 2) throw new CalcError('list_two', 'Enter at least two numbers.')
  if (!isListType(type) && type !== 'FIXED' && count !== 2) throw new CalcError('two_boxes', 'Fill in both boxes.')
  return inputs as number[]
}

/** Throws CalcError for anything that cannot be saved. */
export function computeAmount(type: string, inputs: unknown): number {
  if (!isAmountType(type)) throw new CalcError('unknown_type', 'Unknown amount type.')
  const values = assertInputs(type, inputs)
  const [a, b] = values

  let raw: number
  switch (type) {
    case 'FIXED':
      raw = a
      break
    case 'SUM':
      raw = sum(values)
      break
    case 'AVERAGE':
      raw = sum(values) / values.length
      break
    case 'MULTIPLY':
    case 'RATE_MONTHS':
      raw = a * b
      break
    case 'SPLIT':
      if (b === 0) throw new CalcError('zero_people', "Number of people can't be 0.")
      raw = a / b
      break
    case 'PERCENT':
      raw = (a * b) / 100
      break
  }

  const result = roundToCents(raw)
  if (!Number.isFinite(result) || result <= 0) throw new CalcError('positive', 'The amount must be more than 0.')
  if (result > MAX_AMOUNT) throw new CalcError('too_big', 'The amount is too big.')
  return result
}

/** "1,000" -> 1000. Empty or not a number -> null. */
export function parseBox(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim()
  if (cleaned === '') return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

// 1,250.00 -> 1,250 and 2.50 -> 2.5, like a person would write it
const plain = (n: number) => formatAmount(n).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')

/** The calculation in symbols, e.g. "1,000 × 5". Display only (it can be added to the description). */
export function describeCalculation(type: AmountType, inputs: number[]): string {
  const n = inputs.map(plain)
  switch (type) {
    case 'FIXED':
      return n[0] ?? ''
    case 'SUM':
      return n.join(' + ')
    case 'AVERAGE':
      return `average of ${n.join(', ')}`
    case 'MULTIPLY':
      return `${n[0]} × ${n[1]}`
    case 'RATE_MONTHS':
      return `${n[0]} × ${n[1]} months`
    case 'SPLIT':
      return `${n[0]} ÷ ${n[1]}`
    case 'PERCENT':
      return `${n[0]}% of ${n[1]}`
  }
}

export interface CalcPreview {
  amount: number | null
  /** "1,000 × 5"; '' until the boxes are valid */
  calculation: string
  /** a CalcCode while something is wrong, else null */
  error: CalcCode | null
  /** the only problem is a box still empty (shown calmly, not in red) */
  incomplete: boolean
}

/** What the form shows for the current boxes. `boxes` is the raw text typed. */
export function previewAmount(type: AmountType, boxes: string[]): CalcPreview {
  if (boxes.some((text) => text.trim() === '')) return { amount: null, calculation: '', error: 'fill_boxes', incomplete: true }
  const parsed = boxes.map(parseBox)
  if (parsed.some((value) => value === null)) return { amount: null, calculation: '', error: 'not_number', incomplete: false }
  const values = parsed as number[]
  try {
    const amount = computeAmount(type, values)
    return { amount, calculation: describeCalculation(type, values), error: null, incomplete: false }
  } catch (err) {
    if (err instanceof CalcError) return { amount: null, calculation: '', error: err.code, incomplete: false }
    throw err
  }
}

export const MAX_MEMO_LENGTH = 1000

/** Adds " · 1,000 × 5" to a description. null when it would not fit the length limit. */
export function appendCalculationToMemo(memo: string, calculation: string, max = MAX_MEMO_LENGTH): string | null {
  const base = memo.trim()
  if (calculation === '' || base.endsWith(calculation)) return base
  const joined = base === '' ? calculation : `${base} · ${calculation}`
  return joined.length <= max ? joined : null
}

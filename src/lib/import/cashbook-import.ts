// Paste / import rules for the Cash book: one row of cells becomes one entry,
// or a plain-words reason why not. The server checks every row again.
import type { Category, CategoryType, Transaction } from '../api/types'
import { futureDateError, parseDateInput, parseMoneyInput } from './grid-parse'
import { proofUrlError } from './proof-url'
import { sumMoney } from './grid-rows'
import { countKeys, type ImportTarget, type RowCheck } from './paste-import'
import { SECTION_CATEGORY, SECTION_DIRECTION, type ImportTableInfo } from './sheet-import'

/** What one imported row sends to the bulk endpoint (the cash book id is in the address). */
export interface BulkTransactionRow {
  date: string
  type: CategoryType
  amount: number
  categoryId?: string
  memo?: string
  proofUrl?: string
}

const KIND_WORD: Record<CategoryType, string> = { INCOME: 'in', EXPENSE: 'out' }

interface DraftRow {
  date: string
  memo: string
  categoryId: string
  moneyIn: string
  moneyOut: string
  proofUrl: string
}

// One row of text becomes one entry, or the plain words why not: the same rules and sentences as the Cash book's
// blank add-row on the web (the server checks every row again).
function buildImportEntry(draft: DraftRow, category: Category): { ok: true; input: BulkTransactionRow } | { ok: false; message: string } {
  const date = parseDateInput(draft.date)
  if (!date) return { ok: false, message: 'Date: use a date like 12 May 2026.' }
  const future = futureDateError(date)
  if (future) return { ok: false, message: future }
  const inText = draft.moneyIn.trim()
  const outText = draft.moneyOut.trim()
  if (inText !== '' && outText !== '') return { ok: false, message: 'Fill only one of Money in or Money out.' }
  if (inText === '' && outText === '') return { ok: false, message: 'Amount: fill Money in or Money out.' }
  const side = inText !== '' ? 'in' : 'out'
  const type: CategoryType = side === 'in' ? 'INCOME' : 'EXPENSE'
  if (category.type !== type) return { ok: false, message: `That category is for money ${KIND_WORD[category.type]}.` }
  const proofProblem = proofUrlError(draft.proofUrl)
  if (proofProblem) return { ok: false, message: proofProblem }
  const parsed = parseMoneyInput(side === 'in' ? inText : outText)
  if (parsed.kind === 'error') return { ok: false, message: parsed.message }
  if (parsed.kind === 'empty' || !(parsed.value > 0)) return { ok: false, message: 'The amount must be more than 0.' }
  return { ok: true, input: { date, type, amount: parsed.value, categoryId: category.id, ...(draft.memo.trim() ? { memo: draft.memo.trim() } : {}), ...(draft.proofUrl.trim() ? { proofUrl: draft.proofUrl.trim() } : {}) } }
}

export const CASHBOOK_TARGETS: ImportTarget[] = [
  { id: 'date', label: 'Date', synonyms: ['day', 'when'] },
  { id: 'desc', label: 'Description', synonyms: ['what for', 'details', 'particulars', 'memo', 'narration', 'note', 'notes'] },
  { id: 'cat', label: 'Category', synonyms: ['type', 'head'] },
  { id: 'inn', label: 'Money in', synonyms: ['in', 'income', 'credit', 'received', 'deposit', 'cr'] },
  { id: 'out', label: 'Money out', synonyms: ['out', 'expense', 'debit', 'paid', 'spent', 'dr'] },
  { id: 'proof', label: 'Proof link', synonyms: ['proof', 'link', 'receipt', 'url'] },
  // One amount column for a sheet whose blocks say "(money in)" / "(money out)" in their heading.
  { id: 'amt', label: 'Amount', synonyms: ['amount bdt', 'amount in bdt', 'total', 'value'] },
]


// The group a category made by an import goes under, so it is easy to find and tidy.
export const IMPORTED_GROUP = 'Imported'

export interface CashbookImportRow {
  entry: BulkTransactionRow
  date: string
  amount: number
  type: CategoryType
  memo: string
  // A category that has to be made first (name + kind), when the row's one does not exist yet.
  newCategory: { name: string; type: CategoryType } | null
}

const lower = (text: string) => text.trim().toLowerCase()

// Same date + description + amount = the same entry (the rule of the import screen).
export function cashbookKey(date: string, memo: string, amount: number): string {
  return `${date}|${lower(memo)}|${amount.toFixed(2)}`
}

export function existingCashbookKeys(transactions: Transaction[]): Map<string, number> {
  return countKeys(transactions.map((tx) => cashbookKey(tx.date.slice(0, 10), tx.memo ?? '', tx.amount)))
}

export interface CashbookCheckOptions {
  createCategories: boolean
}

// Checks every row of a paste / import. A category made by the import keeps
// one kind: the first row that uses it decides, a later row of the other kind
// is refused (the same name cannot be both money in and money out).
export function checkCashbookRows(
  list: Record<string, string>[],
  categories: Category[],
  options: CashbookCheckOptions,
): { check: RowCheck<CashbookImportRow>; key: string | null }[] {
  const byName = new Map(categories.map((category) => [lower(category.name), category]))
  const planned = new Map<string, { name: string; type: CategoryType }>()

  return list.map((values) => {
    const date = parseDateInput(values.date ?? '')
    let inText = (values.inn ?? '').trim()
    let outText = (values.out ?? '').trim()
    // A single Amount column goes where the block's heading says.
    const amtText = (values.amt ?? '').trim()
    if (amtText !== '' && inText === '' && outText === '') {
      if (values[SECTION_DIRECTION] === 'in') inText = amtText
      else if (values[SECTION_DIRECTION] === 'out') outText = amtText
      else {
        return {
          check: { status: 'error', message: 'Money in or money out? Use Money in / Money out columns, or a heading that says (money in) or (money out).' } as RowCheck<CashbookImportRow>,
          key: null,
        }
      }
    }
    const side: CategoryType | null = inText !== '' && outText === '' ? 'INCOME' : outText !== '' && inText === '' ? 'EXPENSE' : null
    // No category column? The block's heading names it.
    const name = (values.cat ?? '').trim() || (values[SECTION_CATEGORY] ?? '').trim()
    const fail = (message: string) => ({ check: { status: 'error', message } as RowCheck<CashbookImportRow>, key: null })

    if (!date) return fail('Date: use a date like 12 May 2026.')
    if (inText !== '' && outText !== '') return fail('Fill only one of Money in or Money out.')
    if (side === null) return fail('Amount: fill Money in or Money out.')
    if (name === '') return fail('Category: choose one.')

    let category = byName.get(lower(name))
    let newCategory: CashbookImportRow['newCategory'] = null
    if (category?.isSystem) return fail(`“${category.name}” is posted automatically. Pick another category.`)
    if (!category) {
      if (!options.createCategories) return fail(`Category “${name}” doesn't exist.`)
      const known = planned.get(lower(name))
      if (known && known.type !== side) return fail(`“${name}” can't be both money in and money out.`)
      newCategory = known ?? { name, type: side }
      planned.set(lower(name), newCategory)
      // Check the rest of the row against a stand-in with the right kind.
      category = { id: '', name, type: side, groupName: IMPORTED_GROUP, isSystem: false }
    }

    const built = buildImportEntry({ date: values.date ?? '', memo: values.desc ?? '', categoryId: category.id || 'new', moneyIn: inText, moneyOut: outText, proofUrl: values.proof ?? '' }, { ...category, id: category.id || 'new' })
    if (!built.ok) return fail(built.message)
    const amount = built.input.amount
    const memo = (values.desc ?? '').trim()
    const entry: BulkTransactionRow = { ...built.input, categoryId: newCategory ? undefined : category.id }
    return {
      check: { status: 'ok', row: { entry, date, amount, type: side, memo, newCategory } },
      key: cashbookKey(date, memo, amount),
    }
  })
}

export function summarizeCashbookRows(rows: CashbookImportRow[]): { moneyIn: number; moneyOut: number } {
  return {
    moneyIn: sumMoney(rows.filter((row) => row.type === 'INCOME').map((row) => row.amount)),
    moneyOut: sumMoney(rows.filter((row) => row.type === 'EXPENSE').map((row) => row.amount)),
  }
}

// The categories to make before the entries can be saved, one per name.
export function categoriesToCreate(rows: CashbookImportRow[]): { name: string; type: CategoryType }[] {
  const seen = new Map<string, { name: string; type: CategoryType }>()
  for (const row of rows) {
    if (row.newCategory && !seen.has(lower(row.newCategory.name))) seen.set(lower(row.newCategory.name), row.newCategory)
  }
  return [...seen.values()]
}

// How the import screens recognise a sheet that belongs in the Cash book.
export const CASHBOOK_TABLE: ImportTableInfo = {
  key: 'cashbook',
  label: 'Cash book',
  targets: CASHBOOK_TARGETS,
  nameHint: /ledger|cash|fund|transactions?|entries|bank/i,
  isMatch: (matched) => matched.has('date') && (matched.has('inn') || matched.has('out') || matched.has('amt')),
}

// The money in raw rows, without checking them: for the lines an import leaves
// out on purpose (their date may be blank), so the screen can say how much.
export function moneyOfValues(list: Record<string, string>[]): { moneyIn: number; moneyOut: number } {
  const ins: number[] = []
  const outs: number[] = []
  for (const values of list) {
    const parse = (text: string | undefined) => {
      const parsed = parseMoneyInput(text ?? '')
      return parsed.kind === 'ok' ? parsed.value : 0
    }
    const direction = values[SECTION_DIRECTION]
    const amount = parse(values.amt)
    ins.push(parse(values.inn), direction === 'in' ? amount : 0)
    outs.push(parse(values.out), direction === 'out' ? amount : 0)
  }
  return { moneyIn: sumMoney(ins), moneyOut: sumMoney(outs) }
}

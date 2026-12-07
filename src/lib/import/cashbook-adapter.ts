import type { Category, CategoryType, Transaction } from '../api/types'
import { CASHBOOK_TARGETS, categoriesToCreate, checkCashbookRows, existingCashbookKeys, IMPORTED_GROUP, summarizeCashbookRows, type CashbookImportRow } from './cashbook-import'
import { formatMoneyCell } from './grid-parse'
import type { CommitResult, ImportAdapter } from './paste-import'

// How the Cash book saves what a paste or an imported file brings: the categories it needs first, then every
// entry in one all-or-nothing request. If the entries are refused, the categories made for them go again.
export interface CashbookDeps {
  createCategory: (input: { name: string; type: CategoryType; groupName: string }) => Promise<{ id: string }>
  deleteCategory: (id: string) => Promise<unknown>
  bulk: (rows: CashbookImportRow['entry'][]) => Promise<{ importBatchId: string; created: number }>
  undo: (batchId: string) => Promise<unknown>
}

export async function commitCashbookRows(rows: CashbookImportRow[], deps: CashbookDeps): Promise<CommitResult> {
  const made = new Map<string, string>()
  try {
    for (const wanted of categoriesToCreate(rows)) {
      const created = await deps.createCategory({ name: wanted.name, type: wanted.type, groupName: IMPORTED_GROUP })
      made.set(wanted.name.trim().toLowerCase(), created.id)
    }
    const entries = rows.map((row) => (row.newCategory ? { ...row.entry, categoryId: made.get(row.newCategory.name.trim().toLowerCase()) } : row.entry))
    const result = await deps.bulk(entries)
    return { batchId: result.importBatchId, created: result.created }
  } catch (error) {
    await Promise.allSettled([...made.values()].map((id) => deps.deleteCategory(id)))
    throw error
  }
}

export function cashbookAdapter(categories: Category[], transactions: Transaction[], deps: CashbookDeps): ImportAdapter<CashbookImportRow> {
  return {
    noun: 'entries',
    singular: 'entry',
    title: 'Cash book',
    targets: CASHBOOK_TARGETS,
    offersNewCategories: true,
    existing: existingCashbookKeys(transactions),
    check: (list, options) => checkCashbookRows(list, categories, options),
    summarize: (rows) => {
      const { moneyIn, moneyOut } = summarizeCashbookRows(rows)
      return `${formatMoneyCell(moneyIn)} money in, ${formatMoneyCell(moneyOut)} money out`
    },
    commit: (rows) => commitCashbookRows(rows, deps),
    undo: (batchId) => deps.undo(batchId),
  }
}

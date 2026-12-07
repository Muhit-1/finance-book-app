import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { bulkCreateEntries, undoEntryBatch, useAllEntries } from '../api/entries'
import { invalidateData } from '../api/invalidate'
import { useCategories } from '../api/hooks'
import { useCreateCategory, useDeleteCategory } from '../api/categories'
import { cashbookAdapter } from './cashbook-adapter'
import { moneyOfValues, summarizeCashbookRows, type CashbookImportRow } from './cashbook-import'
import { runnerOf, type ImportRunner } from './paste-import'

/** The Cash book as the paste and import screens use it, or null until its categories and entries are loaded. */
export function useCashbookRunner(businessId: string | undefined, accountId: string | undefined): ImportRunner | null {
  const queryClient = useQueryClient()
  const { data: categories } = useCategories(businessId)
  const { data: entries } = useAllEntries(businessId, accountId)
  const createCategory = useCreateCategory(businessId).mutateAsync
  const deleteCategory = useDeleteCategory(businessId).mutateAsync

  return useMemo(() => {
    if (!businessId || !accountId || !categories || !entries) return null
    const adapter = cashbookAdapter(categories, entries, {
      createCategory: (input) => createCategory(input),
      deleteCategory: (id) => deleteCategory(id),
      bulk: (rows) => bulkCreateEntries(businessId, accountId, rows),
      undo: async (batchId) => {
        await undoEntryBatch(businessId, accountId, batchId)
        invalidateData(queryClient)
      },
    })
    const base = runnerOf<CashbookImportRow>(adapter, summarizeCashbookRows, moneyOfValues)
    return {
      ...base,
      commit: async (rows, options) => {
        const result = await base.commit(rows, options)
        invalidateData(queryClient)
        return result
      },
    }
  }, [businessId, accountId, categories, entries, createCategory, deleteCategory, queryClient])
}

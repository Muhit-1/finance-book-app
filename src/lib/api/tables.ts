import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { invalidateData } from './invalidate'
import type { EngineRow, EngineRows, EngineSummary, EngineTable, FnRow, FormulaPreview, RuleConfig, RulePreview, RuleSaveResult, TableField, TableViewInfo, TemplateInfo, TypeChangePreview, ViewConfig, ViewFilter } from './types'

// The table engine: every table, column, row and saved view of a business.

const base = (businessId: string | undefined) => `/businesses/${businessId}/tables`

export function useTables(businessId: string | undefined) {
  return useQuery({
    queryKey: ['tables', businessId],
    queryFn: () => api.get<EngineTable[]>(base(businessId)),
    enabled: Boolean(businessId),
  })
}

export interface RowsQuery {
  viewId?: string
  filters?: ViewFilter[]
  sort?: string
  dir?: 'asc' | 'desc'
  q?: string
}

const ROWS_PAGE = 50

export function rowsParams(query: RowsQuery): string {
  const params = new URLSearchParams()
  if (query.viewId) params.set('viewId', query.viewId)
  if (query.filters?.length) params.set('filters', JSON.stringify(query.filters))
  if (query.sort) params.set('sort', query.sort)
  if (query.dir) params.set('dir', query.dir)
  if (query.q?.trim()) params.set('q', query.q.trim())
  return params.toString()
}

/** The definition of the rows query, shared by the screen and the background download so they use the same copy. */
export function rowsQueryOptions(businessId: string | undefined, tableId: string | undefined, query: RowsQuery = {}) {
  const extra = rowsParams(query)
  return {
    queryKey: ['table-rows', businessId, tableId, extra] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam }: { pageParam: number }) => api.get<EngineRows>(`${base(businessId)}/${tableId}/rows?limit=${ROWS_PAGE}&offset=${pageParam}${extra ? `&${extra}` : ''}`),
    getNextPageParam: (last: EngineRows) => (last.offset + last.rows.length < last.total ? last.offset + last.rows.length : undefined),
  }
}

/** `enabled: false` only reads what the phone already holds and never asks the server. */
export function useTableRows(businessId: string | undefined, tableId: string | undefined, query: RowsQuery = {}, enabled = true) {
  return useInfiniteQuery({
    ...rowsQueryOptions(businessId, tableId, query),
    enabled: enabled && Boolean(businessId) && Boolean(tableId),
    placeholderData: keepPreviousData,
  })
}

export function useTableSummary(businessId: string | undefined, tableId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['table-summary', businessId, tableId],
    queryFn: () => api.get<EngineSummary>(`${base(businessId)}/${tableId}/summary`),
    enabled: Boolean(businessId) && Boolean(tableId) && enabled,
    placeholderData: keepPreviousData,
  })
}

// any change to a row can change a formula, a rollup, a link name or a function row anywhere, and posted rows
// change the Cash book
function useRefresh() {
  const queryClient = useQueryClient()
  return () => invalidateData(queryClient)
}

export function useCreateTable(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: { name?: string; columns?: number }) => api.post<EngineTable>(base(businessId), input),
    onSuccess: refresh,
  })
}

export function useUpdateTable(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; name?: string; color?: string | null; fnRows?: FnRow[] }) => api.patch<EngineTable>(`${base(businessId)}/${id}`, input),
    onSuccess: refresh,
  })
}

export function useReorderTables(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (ids: string[]) => api.patch<{ ids: string[] }>(`${base(businessId)}/order`, { ids }),
    onSuccess: refresh,
  })
}

// A copy of a table (its columns, and its rows when asked). Other tables' roll-ups and posting rules are not copied.
export function useDuplicateTable(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, withRows }: { id: string; withRows: boolean }) => api.post<EngineTable & { skippedColumns?: string[] }>(`${base(businessId)}/${id}/duplicate`, { withRows }),
    onSuccess: refresh,
  })
}

export function useDeleteTable(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base(businessId)}/${id}`),
    onSuccess: refresh,
  })
}

export function useRestoreTable(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.post<EngineTable>(`${base(businessId)}/${id}/restore`),
    onSuccess: refresh,
  })
}

export interface FieldInput {
  name: string
  type: string
  config?: Record<string, unknown>
}

export function useCreateField(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: FieldInput) => api.post<TableField>(`${base(businessId)}/${tableId}/fields`, input),
    onSuccess: refresh,
  })
}

export function useUpdateField(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; name?: string; config?: Record<string, unknown>; type?: string; allowLoss?: boolean }) => api.patch<TableField>(`${base(businessId)}/${tableId}/fields/${id}`, input),
    onSuccess: refresh,
  })
}

export function useDeleteField(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base(businessId)}/${tableId}/fields/${id}`),
    onSuccess: refresh,
  })
}

export function useRestoreField(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.post<TableField>(`${base(businessId)}/${tableId}/fields/${id}/restore`),
    onSuccess: refresh,
  })
}

export function useDeleteRow(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base(businessId)}/${tableId}/rows/${id}`),
    onSuccess: refresh,
  })
}

// Several rows go to the Trash together (30 days, then gone), all or nothing.
export function useBulkDeleteRows(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (ids: string[]) => api.post<{ deleted: number }>(`${base(businessId)}/${tableId}/rows/delete`, { ids }),
    onSuccess: refresh,
  })
}

// Several rows changed together, all or nothing (the date fix of the posting line).
export function useBulkUpdateRows(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (rows: { id: string; values: Record<string, unknown>; version?: number }[]) => api.patch<{ updated: number }>(`${base(businessId)}/${tableId}/rows/bulk`, { rows }),
    onSuccess: refresh,
  })
}

export function useRestoreRow(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.post<EngineRow>(`${base(businessId)}/${tableId}/rows/${id}/restore`),
    onSuccess: refresh,
  })
}

export function useSaveView(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: { id?: string; name?: string; shared?: boolean; config?: ViewConfig }) =>
      input.id
        ? api.patch<TableViewInfo>(`${base(businessId)}/${tableId}/views/${input.id}`, { name: input.name, config: input.config })
        : api.post<TableViewInfo>(`${base(businessId)}/${tableId}/views`, { name: input.name, shared: input.shared, config: input.config }),
    onSuccess: refresh,
  })
}

export function useDeleteView(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base(businessId)}/${tableId}/views/${id}`),
    onSuccess: refresh,
  })
}

export function previewFormula(businessId: string, tableId: string, input: { formula: string; fieldId?: string; rowId?: string; mode?: 'row' | 'column' }) {
  return api.post<FormulaPreview>(`${base(businessId)}/${tableId}/formula-preview`, input)
}

// What a new type would do to the values of a column; nothing is changed.
export function previewTypeChange(businessId: string, tableId: string, fieldId: string, input: { type: string }) {
  return api.patch<TypeChangePreview>(`${base(businessId)}/${tableId}/fields/${fieldId}`, { ...input, dryRun: true })
}

export function useTemplates(businessId: string | undefined) {
  return useQuery({
    queryKey: ['table-templates', businessId],
    queryFn: () => api.get<TemplateInfo[]>(`${base(businessId)}/templates`),
    enabled: Boolean(businessId),
    staleTime: 10 * 60_000,
  })
}

export function useApplyTemplate(businessId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (key: string) => api.post<EngineTable[]>(`${base(businessId)}/from-template`, { key }),
    onSuccess: refresh,
  })
}

export function useSaveRule(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: { id?: string; config?: RuleConfig; enabled?: boolean }) =>
      input.id
        ? api.patch<RuleSaveResult>(`${base(businessId)}/${tableId}/rules/${input.id}`, { config: input.config, enabled: input.enabled })
        : api.post<RuleSaveResult>(`${base(businessId)}/${tableId}/rules`, { config: input.config, enabled: input.enabled }),
    onSuccess: refresh,
  })
}

export function useDeleteRule(businessId: string | undefined, tableId: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => api.delete<{ id: string; removed: number }>(`${base(businessId)}/${tableId}/rules/${id}`),
    onSuccess: refresh,
  })
}

export function previewRule(businessId: string, tableId: string, config: RuleConfig) {
  return api.post<RulePreview>(`${base(businessId)}/${tableId}/rules/preview`, { config })
}

// ---------- Upload a sheet ----------

export interface ImportReport {
  dryRun: boolean
  importBatchId: string
  tables: { id: string; name: string; renamedFrom?: string; rows: number; columns: number }[]
  formulas: { checked: number; matched: number; differ: number; samples: { table: string; column: string; row: number; expected: unknown; got: unknown }[] }
  links: { linked: number; unlinked: number; samples: { table: string; column: string; row: number; value: string }[] }
  dropped: { count: number; samples: { table: string; column: string; row: number; message: string }[] }
  rules: { table: string; posting: number; of: number; total: number }[]
  posted: number
}

/** A sheet turned into tables. `dryRun` builds everything on the server and takes it back, for the review screen. */
export function importSheet(businessId: string, plan: unknown, dryRun: boolean) {
  return api.post<ImportReport>(`/businesses/${businessId}/import`, { ...(plan as object), dryRun })
}

export function undoImport(businessId: string, batchId: string) {
  return api.delete<{ deleted: number }>(`/businesses/${businessId}/import/${batchId}`)
}

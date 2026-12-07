import type { EngineTable, FieldType, FnKind, FnRow, RuleConfig, TableField, ViewFilter } from './api/types'

// Designing a table on the phone: columns of every type, the "Posts to Cash book" rule, filters, function rows.
// These rules mirror the server's (finance-books-api/src/tables/field-config.ts, posting-rule.ts, view-filter.ts) so
// a person is told what is wrong before anything is sent; the server checks again and has the last word.

export const FIELD_TYPES: FieldType[] = ['TEXT', 'NUMBER', 'MONEY', 'DATE', 'CHOICE', 'TICK', 'AUTO', 'LINK', 'LOOKUP', 'ROLLUP', 'FORMULA']
export const ROLLUP_HOW = ['sum', 'count', 'avg', 'min', 'max'] as const
export type RollupHow = (typeof ROLLUP_HOW)[number]

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// ---------- columns ----------

export interface ColumnDraft {
  name: string
  type: FieldType
  /** one choice per line */
  options: string
  prefix: string
  targetTableId: string
  multiple: boolean
  linkFieldId: string
  lookupFieldId: string
  sourceTableId: string
  viaFieldId: string
  rollupFieldId: string
  how: RollupHow
  formula: string
}

export function emptyColumn(): ColumnDraft {
  return { name: '', type: 'TEXT', options: '', prefix: '', targetTableId: '', multiple: false, linkFieldId: '', lookupFieldId: '', sourceTableId: '', viaFieldId: '', rollupFieldId: '', how: 'sum', formula: '' }
}

export function columnDraftFrom(field: TableField): ColumnDraft {
  const c = field.config
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    ...emptyColumn(),
    name: field.name,
    type: field.type,
    options: Array.isArray(c.options) ? (c.options as string[]).join('\n') : '',
    prefix: str(c.prefix),
    targetTableId: str(c.targetTableId),
    multiple: c.multiple === true,
    linkFieldId: str(c.linkFieldId),
    lookupFieldId: field.type === 'LOOKUP' ? str(c.fieldId) : '',
    sourceTableId: str(c.sourceTableId),
    viaFieldId: str(c.viaFieldId),
    rollupFieldId: field.type === 'ROLLUP' ? str(c.fieldId) : '',
    how: (ROLLUP_HOW as readonly string[]).includes(str(c.how)) ? (str(c.how) as RollupHow) : 'sum',
    formula: str(c.formula),
  }
}

export type ColumnErrorKey = 'name' | 'options' | 'prefix' | 'target' | 'link' | 'lookup' | 'source' | 'via' | 'rollup' | 'formula'
export type ColumnErrors = Partial<Record<ColumnErrorKey, string>>

/** the link columns of a table, to look through */
export const linkFields = (table: Pick<EngineTable, 'fields'>): TableField[] => table.fields.filter((f) => f.type === 'LINK')

/** the tables a link may point at: the person's own tables (not the Cash book or Invoices) */
export const linkTargets = (tables: EngineTable[]): EngineTable[] => tables.filter((t) => t.kind === 'TABLE')

/** the columns of the table a link column points at (for "show a column of the linked row") */
export function lookupFields(tables: EngineTable[], table: EngineTable, linkFieldId: string): TableField[] {
  const link = table.fields.find((f) => f.id === linkFieldId && f.type === 'LINK')
  const target = tables.find((t) => t.id === link?.config.targetTableId)
  return target?.fields ?? []
}

/** other tables with a link column that points at this table, with those link columns */
export function rollupSources(tables: EngineTable[], table: EngineTable): { table: EngineTable; via: TableField[] }[] {
  return tables
    .map((t) => ({ table: t, via: t.fields.filter((f) => f.type === 'LINK' && f.config.targetTableId === table.id) }))
    .filter((s) => s.via.length > 0)
}

export function buildColumn(draft: ColumnDraft, ctx: { tables: EngineTable[]; table: EngineTable; fieldId?: string }): { ok: true; name: string; type: FieldType; config: Record<string, unknown> } | { ok: false; errors: ColumnErrors } {
  const errors: ColumnErrors = {}
  const name = draft.name.trim()
  if (!name) errors.name = 'columns.nameRequired'
  else if (name.length > 60) errors.name = 'columns.nameTooLong'
  else if (/[{}[\]]/.test(name)) errors.name = 'columns.nameChars'
  else if (ctx.table.fields.some((f) => f.id !== ctx.fieldId && same(f.name, name))) errors.name = 'columns.nameTaken'

  let config: Record<string, unknown> = {}
  switch (draft.type) {
    case 'CHOICE': {
      const options = [...new Set(draft.options.split('\n').map((o) => o.trim()).filter(Boolean))]
      if (options.length === 0) errors.options = 'columns.optionsRequired'
      else if (options.length > 100 || options.some((o) => o.length > 100)) errors.options = 'columns.optionsTooLong'
      config = { options }
      break
    }
    case 'AUTO':
      if (draft.prefix.length > 10) errors.prefix = 'columns.prefixTooLong'
      config = { prefix: draft.prefix }
      break
    case 'LINK': {
      const target = ctx.tables.find((t) => t.id === draft.targetTableId)
      if (!target || target.kind !== 'TABLE') errors.target = 'columns.targetRequired'
      config = { targetTableId: draft.targetTableId, multiple: draft.multiple }
      break
    }
    case 'LOOKUP': {
      const link = ctx.table.fields.find((f) => f.id === draft.linkFieldId && f.type === 'LINK')
      if (!link) errors.link = 'columns.linkRequired'
      else if (!lookupFields(ctx.tables, ctx.table, link.id).some((f) => f.id === draft.lookupFieldId)) errors.lookup = 'columns.lookupRequired'
      config = { linkFieldId: draft.linkFieldId, fieldId: draft.lookupFieldId }
      break
    }
    case 'ROLLUP': {
      const source = rollupSources(ctx.tables, ctx.table).find((s) => s.table.id === draft.sourceTableId)
      if (!source) errors.source = 'columns.sourceRequired'
      else if (!source.via.some((f) => f.id === draft.viaFieldId)) errors.via = 'columns.viaRequired'
      else if (!source.table.fields.some((f) => f.id === draft.rollupFieldId)) errors.rollup = 'columns.rollupRequired'
      config = { sourceTableId: draft.sourceTableId, viaFieldId: draft.viaFieldId, fieldId: draft.rollupFieldId, how: draft.how }
      break
    }
    case 'FORMULA':
      if (!draft.formula.trim()) errors.formula = 'columns.formulaRequired'
      config = { formula: draft.formula }
      break
    default:
      break
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, name, type: draft.type, config }
}

// ---------- "Posts to Cash book" rules ----------

export const MAX_RULES = 5
export const MAX_CONDITIONS = 5
const AMOUNT_TYPES: FieldType[] = ['MONEY', 'NUMBER', 'FORMULA', 'ROLLUP', 'LOOKUP']
const DATE_TYPES: FieldType[] = ['DATE', 'FORMULA', 'LOOKUP']

export const amountFields = (table: Pick<EngineTable, 'fields'>) => table.fields.filter((f) => AMOUNT_TYPES.includes(f.type))
export const dateFields = (table: Pick<EngineTable, 'fields'>) => table.fields.filter((f) => DATE_TYPES.includes(f.type))

export function emptyRule(table: Pick<EngineTable, 'fields'>): RuleConfig {
  return { amountFieldId: amountFields(table)[0]?.id ?? '', dateFieldId: dateFields(table).find((f) => f.type === 'DATE')?.id ?? null, direction: 'IN', conditions: [], category: '', description: '' }
}

export type RuleErrorKey = 'amount' | 'date' | 'conditions' | 'category' | 'description'

export function buildRule(rule: RuleConfig, table: Pick<EngineTable, 'fields'>): { ok: true; config: RuleConfig } | { ok: false; errors: Partial<Record<RuleErrorKey, string>> } {
  const errors: Partial<Record<RuleErrorKey, string>> = {}
  if (!amountFields(table).some((f) => f.id === rule.amountFieldId)) errors.amount = 'rules.amountRequired'
  if (rule.dateFieldId && !dateFields(table).some((f) => f.id === rule.dateFieldId)) errors.date = 'rules.dateInvalid'
  if (rule.conditions.length > MAX_CONDITIONS) errors.conditions = 'rules.tooManyConditions'
  else if (rule.conditions.some((c) => !table.fields.some((f) => f.id === c.fieldId))) errors.conditions = 'rules.conditionInvalid'
  if (rule.category.trim().length > 60) errors.category = 'entry.tooLong'
  if (rule.description.trim().length > 120) errors.description = 'entry.tooLong'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, config: { ...rule, dateFieldId: rule.dateFieldId || null, category: rule.category.trim(), description: rule.description.trim() } }
}

// ---------- filters ----------

export type FilterOp = ViewFilter['op']

const TEXT_OPS: FilterOp[] = ['contains', 'eq', 'ne', 'empty', 'notempty']
const NUMBER_OPS: FilterOp[] = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'empty', 'notempty']
const CHOICE_OPS: FilterOp[] = ['eq', 'ne', 'in', 'nin', 'empty', 'notempty']

/** the filters that make sense for a column of this type */
export function opsFor(field: Pick<TableField, 'type'>): FilterOp[] {
  switch (field.type) {
    case 'NUMBER':
    case 'MONEY':
    case 'DATE':
    case 'AUTO':
    case 'ROLLUP':
      return NUMBER_OPS
    case 'CHOICE':
      return CHOICE_OPS
    case 'TICK':
      return ['eq']
    case 'LINK':
      return ['contains', 'empty', 'notempty']
    default:
      return TEXT_OPS
  }
}

export const needsValue = (op: FilterOp) => op !== 'empty' && op !== 'notempty'

/** Turns what was typed into the value a filter takes; null = nothing usable yet. */
export function filterValue(field: Pick<TableField, 'type'>, op: FilterOp, text: string, ticked = true): ViewFilter['value'] | null {
  if (!needsValue(op)) return undefined
  if (field.type === 'TICK') return ticked
  if (op === 'in' || op === 'nin') {
    const list = text.split(',').map((x) => x.trim()).filter(Boolean)
    return list.length > 0 ? list : null
  }
  const t = text.trim()
  if (t === '') return null
  if (field.type === 'NUMBER' || field.type === 'MONEY') {
    const n = Number(t.replace(/[,\s]/g, ''))
    return Number.isFinite(n) ? n : null
  }
  return t
}

export function buildFilter(field: Pick<TableField, 'id' | 'type'>, op: FilterOp, text: string, ticked = true): ViewFilter | null {
  const value = filterValue(field, op, text, ticked)
  if (needsValue(op) && value === null) return null
  return needsValue(op) ? { fieldId: field.id, op, value } : { fieldId: field.id, op }
}

// ---------- function rows (the totals under a table) ----------

export const MAX_FN_ROWS = 6
const NUMERIC: FieldType[] = ['NUMBER', 'MONEY', 'FORMULA', 'ROLLUP', 'LOOKUP', 'AUTO']

/** the functions a footer cell of this column can show */
export function fnsFor(field: Pick<TableField, 'type'>): FnKind[] {
  return NUMERIC.includes(field.type) ? ['sum', 'avg', 'count', 'min', 'max', 'last', 'formula'] : ['count', 'last', 'formula']
}

export function newFnRow(label: string, id: string): FnRow {
  return { id, label: label.trim(), cells: {} }
}

export function setFnCell(row: FnRow, fieldId: string, fn: FnKind | null, formula = ''): FnRow {
  const cells = { ...row.cells }
  if (fn === null) delete cells[fieldId]
  else cells[fieldId] = fn === 'formula' ? { fn, formula } : { fn }
  return { ...row, cells }
}

export function checkFnRows(rows: FnRow[]): string | null {
  if (rows.length > MAX_FN_ROWS) return 'fn.tooMany'
  if (rows.some((r) => !r.label.trim() || r.label.length > 40)) return 'fn.labelInvalid'
  if (rows.some((r) => Object.values(r.cells).some((c) => c.fn === 'formula' && !c.formula?.trim()))) return 'fn.formulaRequired'
  return null
}

import type { FieldType, TableField } from './api/types'

// The real grid (columns side by side, like a sheet) is for a wide screen: a tablet, or a phone turned sideways.
// A narrow screen shows cards instead.
export const WIDE_FROM = 720

export const isWide = (width: number) => width >= WIDE_FROM

const BASE: Record<FieldType, number> = {
  TEXT: 180,
  NUMBER: 110,
  MONEY: 130,
  DATE: 120,
  CHOICE: 130,
  TICK: 72,
  AUTO: 110,
  LINK: 170,
  LOOKUP: 150,
  ROLLUP: 130,
  FORMULA: 130,
}

/** how wide a column is drawn: by its type, a little more for a long name, never absurd */
export function columnWidth(field: Pick<TableField, 'type' | 'name'>): number {
  const byName = field.name.length * 8 + 40
  return Math.min(260, Math.max(BASE[field.type] ?? 140, field.type === 'TICK' ? 72 : byName))
}

export function gridWidth(fields: Pick<TableField, 'type' | 'name'>[], rowNumberWidth = 48): number {
  return rowNumberWidth + fields.reduce((sum, f) => sum + columnWidth(f), 0)
}

/** numbers sit at the right edge, ticks in the middle, everything else at the left */
export function alignOf(type: FieldType): 'left' | 'right' | 'center' {
  if (type === 'NUMBER' || type === 'MONEY' || type === 'ROLLUP' || type === 'FORMULA' || type === 'AUTO') return type === 'AUTO' ? 'left' : 'right'
  return type === 'TICK' ? 'center' : 'left'
}

/** the name a new column starts with ("Column 3"): the header shows a faint hint instead, so a blank sheet looks blank */
export const isDefaultColumnName = (name: string) => /^Column \d+$/.test(name)

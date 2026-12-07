import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Select } from '@/components/Select'
import { Sheet } from '@/components/Sheet'
import { Button, Chip, ErrorNote, Row, SectionTitle, SwitchRow, Text, TextField } from '@/components/ui'
import { FilterAdder } from './FilterAdder'
import { describeError } from '@/lib/api/client'
import { useDeleteView, useSaveView } from '@/lib/api/tables'
import type { EngineTable, TableField, ViewFilter } from '@/lib/api/types'
import { space } from '@/lib/theme'

export interface Sort {
  fieldId: string
  dir: 'asc' | 'desc'
}

/** a filter in words, for the list of what is on */
export function filterText(filter: ViewFilter, fields: TableField[], t: (key: string) => string): string {
  const name = fields.find((f) => f.id === filter.fieldId)?.name ?? '?'
  const value = filter.value === undefined || filter.value === null ? '' : Array.isArray(filter.value) ? filter.value.join(', ') : filter.value === true ? t('common.yes') : filter.value === false ? t('common.no') : String(filter.value)
  return `${name} ${t(`filters.op_${filter.op}`)}${value ? ` ${value}` : ''}`
}

// Narrow a table down (filters), order it (sort), and keep a combination as a named view.
export function FilterSheet({
  visible,
  onClose,
  businessId,
  table,
  filters,
  sort,
  onChange,
  activeViewId,
  onPickView,
}: {
  visible: boolean
  onClose: () => void
  businessId: string
  table: EngineTable
  filters: ViewFilter[]
  sort: Sort | null
  onChange: (next: { filters: ViewFilter[]; sort: Sort | null }) => void
  activeViewId?: string
  // a saved view was picked (undefined = all rows)
  onPickView?: (viewId: string | undefined) => void
}) {
  const { t } = useTranslation()
  const saveView = useSaveView(businessId, table.id)
  const removeView = useDeleteView(businessId, table.id)
  const [viewName, setViewName] = useState('')
  const [shared, setShared] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const active = table.views?.find((v) => v.id === activeViewId)

  async function save() {
    const name = viewName.trim()
    if (!name) return setProblem(t('filters.viewNameRequired'))
    setProblem(null)
    try {
      await saveView.mutateAsync({ name, shared, config: { filters, sort, hidden: [], order: [], widths: {} } })
      setViewName('')
      onClose()
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('filters.title')}>
      {onPickView && (table.views ?? []).length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>{t('filters.views')}</SectionTitle>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={t('tablex.allRows')} selected={!activeViewId} onPress={() => onPickView(undefined)} />
            {(table.views ?? []).map((v) => (
              <Chip key={v.id} label={v.name} selected={activeViewId === v.id} onPress={() => onPickView(v.id)} />
            ))}
          </Row>
        </View>
      ) : null}
      {active ? <Text soft>{t('filters.viewOn', { name: active.name })}</Text> : null}
      {filters.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>{t('filters.on')}</SectionTitle>
          {filters.map((f, index) => (
            <Row key={index} style={{ justifyContent: 'space-between' }}>
              <Text style={{ flex: 1 }}>{filterText(f, table.fields, t)}</Text>
              <Button kind="ghost" label={t('common.clear')} onPress={() => onChange({ filters: filters.filter((_, i) => i !== index), sort })} />
            </Row>
          ))}
        </View>
      ) : null}

      <SectionTitle>{t('filters.add')}</SectionTitle>
      <FilterAdder fields={table.fields} buttonLabel={t('filters.addButton')} onAdd={(filter) => onChange({ filters: [...filters, filter], sort })} />

      <SectionTitle>{t('filters.sort')}</SectionTitle>
      <Select<string>
        label={t('filters.sortBy')}
        value={sort?.fieldId ?? ''}
        options={[{ value: '', label: t('common.none') }, ...table.fields.map((f) => ({ value: f.id, label: f.name }))]}
        onChange={(id) => onChange({ filters, sort: id ? { fieldId: id, dir: sort?.dir ?? 'asc' } : null })}
      />
      {sort ? (
        <Row>
          <Chip label={t('filters.ascending')} selected={sort.dir === 'asc'} onPress={() => onChange({ filters, sort: { ...sort, dir: 'asc' } })} />
          <Chip label={t('filters.descending')} selected={sort.dir === 'desc'} onPress={() => onChange({ filters, sort: { ...sort, dir: 'desc' } })} />
        </Row>
      ) : null}

      {filters.length > 0 || sort ? (
        <>
          <SectionTitle>{t('filters.saveView')}</SectionTitle>
          <TextField label={t('filters.viewName')} value={viewName} onChangeText={setViewName} maxLength={60} />
          {table.canDesign ? <SwitchRow label={t('filters.shared')} hint={t('filters.sharedHint')} value={shared} onValueChange={setShared} /> : null}
          <Button label={t('filters.saveButton')} loading={saveView.isPending} onPress={() => void save()} />
        </>
      ) : null}
      {active ? <Button kind="danger" label={t('filters.deleteView')} loading={removeView.isPending} onPress={() => void removeView.mutateAsync(active.id).then(() => onChange({ filters: [], sort: null }))} /> : null}
      {problem ? <ErrorNote message={problem} /> : null}
      {filters.length > 0 || sort ? <Button kind="ghost" label={t('filters.clearAll')} onPress={() => onChange({ filters: [], sort: null })} /> : null}
    </Sheet>
  )
}

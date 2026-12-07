import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Select } from '@/components/Select'
import { useUndo } from '@/components/Undo'
import { Button, Chip, ErrorNote, Loading, Note, Row, Screen, SwitchRow, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { previewFormula, useCreateField, useTables, useUpdateField } from '@/lib/api/tables'
import type { EngineTable, FieldType, FormulaPreview } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { buildColumn, columnDraftFrom, emptyColumn, FIELD_TYPES, linkFields, linkTargets, lookupFields, ROLLUP_HOW, rollupSources, type ColumnDraft } from '@/lib/table-design'
import { space, usePalette } from '@/lib/theme'
import { useDebounced } from '@/lib/useDebounced'

const FORMULA_FUNCTIONS = ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'ROUND', 'IF', 'AND', 'OR', 'IFERROR', 'SUMIF', 'COUNTIF', 'CONCAT', 'TODAY']
const OPERATORS = ['+', '-', '*', '/', '(', ')', ',', '=', '<>', '>', '<', '&']
const ROLLUP_SOURCE_TYPES: FieldType[] = ['MONEY', 'NUMBER', 'FORMULA', 'ROLLUP', 'LOOKUP']

// Add a column, or change one. One place for every type: a column's settings are what make it a plain list, a link
// to another table, a worked-out number or a formula. The type of a saved column cannot change.
export default function ColumnScreen() {
  const { id, fieldId } = useLocalSearchParams<{ id: string; fieldId?: string }>()
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: tables, isLoading } = useTables(business?.id)
  const table = tables?.find((x) => x.id === id)
  if (isLoading || !table || !tables || !business) return <Loading />
  const field = fieldId ? table.fields.find((f) => f.id === fieldId) : undefined
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: field ? t('columns.edit') : t('columns.add') }} />
      <ColumnForm key={field?.id ?? 'new'} businessId={business.id} table={table} tables={tables} fieldId={field?.id} initial={field ? columnDraftFrom(field) : emptyColumn()} />
    </Screen>
  )
}

function ColumnForm({ businessId, table, tables, fieldId, initial }: { businessId: string; table: EngineTable; tables: EngineTable[]; fieldId?: string; initial: ColumnDraft }) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { notify } = useUndo()
  const create = useCreateField(businessId, table.id)
  const update = useUpdateField(businessId, table.id)
  const [draft, setDraft] = useState<ColumnDraft>(initial)
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const editing = Boolean(fieldId)
  const set = <K extends keyof ColumnDraft>(key: K, value: ColumnDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const built = useMemo(() => buildColumn(draft, { tables, table, fieldId }), [draft, tables, table, fieldId])
  const errors = !built.ok ? built.errors : {}
  const err = (key: keyof typeof errors) => (submitted && errors[key] ? t(errors[key] as string) : null)

  const links = linkFields(table)
  const targets = linkTargets(tables)
  const lookupChoices = lookupFields(tables, table, draft.linkFieldId)
  const sources = rollupSources(tables, table)
  const source = sources.find((s) => s.table.id === draft.sourceTableId)

  async function save() {
    setSubmitted(true)
    setFailure(null)
    if (!built.ok) return
    try {
      if (fieldId) await update.mutateAsync({ id: fieldId, name: built.name, config: built.config })
      else await create.mutateAsync({ name: built.name, type: built.type, config: built.config })
      notify(t('common.saved'))
      router.back()
    } catch (e) {
      setFailure(e)
    }
  }

  return (
    <View style={{ gap: space.md }}>
      <TextField label={t('common.name')} value={draft.name} onChangeText={(v) => set('name', v)} maxLength={60} error={err('name')} autoFocus={!editing} />
      <Select<FieldType>
        label={t('columns.type')}
        value={draft.type}
        options={FIELD_TYPES.map((value) => ({ value, label: t(`columns.type_${value}`), hint: t(`columns.hint_${value}`) }))}
        onChange={(v) => set('type', v)}
        disabled={editing}
      />

      {draft.type === 'CHOICE' ? <TextField label={t('columns.options')} value={draft.options} onChangeText={(v) => set('options', v)} multiline placeholder={t('columns.optionsHint')} error={err('options')} /> : null}
      {draft.type === 'AUTO' ? <TextField label={t('columns.prefix')} value={draft.prefix} onChangeText={(v) => set('prefix', v)} maxLength={10} placeholder="ORD-" error={err('prefix')} /> : null}

      {draft.type === 'LINK' ? (
        <>
          <Select<string> label={t('columns.target')} value={draft.targetTableId} options={targets.map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => set('targetTableId', v)} placeholder={t('columns.chooseTable')} error={err('target')} />
          <SwitchRow label={t('columns.multiple')} hint={t('columns.multipleHint')} value={draft.multiple} onValueChange={(v) => set('multiple', v)} />
        </>
      ) : null}

      {draft.type === 'LOOKUP' ? (
        <>
          {links.length === 0 ? <Note tone="warn" message={t('columns.needLink')} /> : null}
          <Select<string> label={t('columns.throughLink')} value={draft.linkFieldId} options={links.map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => setDraft((d) => ({ ...d, linkFieldId: v, lookupFieldId: '' }))} placeholder={t('columns.chooseColumn')} error={err('link')} />
          <Select<string> label={t('columns.showColumn')} value={draft.lookupFieldId} options={lookupChoices.map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => set('lookupFieldId', v)} placeholder={t('columns.chooseColumn')} disabled={!draft.linkFieldId} error={err('lookup')} />
        </>
      ) : null}

      {draft.type === 'ROLLUP' ? (
        <>
          {sources.length === 0 ? <Note tone="warn" message={t('columns.needSource', { name: table.name })} /> : null}
          <Select<string> label={t('columns.sourceTable')} value={draft.sourceTableId} options={sources.map((s) => ({ value: s.table.id, label: s.table.name }))} onChange={(v) => setDraft((d) => ({ ...d, sourceTableId: v, viaFieldId: '', rollupFieldId: '' }))} placeholder={t('columns.chooseTable')} error={err('source')} />
          <Select<string> label={t('columns.viaLink')} value={draft.viaFieldId} options={(source?.via ?? []).map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => set('viaFieldId', v)} placeholder={t('columns.chooseColumn')} disabled={!source} error={err('via')} />
          <Select<string>
            label={t('columns.addUpColumn')}
            value={draft.rollupFieldId}
            options={(source?.table.fields ?? []).filter((x) => draft.how === 'count' || ROLLUP_SOURCE_TYPES.includes(x.type)).map((x) => ({ value: x.id, label: x.name }))}
            onChange={(v) => set('rollupFieldId', v)}
            placeholder={t('columns.chooseColumn')}
            disabled={!source}
            error={err('rollup')}
          />
          <Row style={{ flexWrap: 'wrap' }}>
            {ROLLUP_HOW.map((how) => (
              <Chip key={how} label={t(`columns.how_${how}`)} selected={draft.how === how} onPress={() => set('how', how)} />
            ))}
          </Row>
        </>
      ) : null}

      {draft.type === 'FORMULA' ? (
        <>
          <TextField label={t('columns.formula')} value={draft.formula} onChangeText={(v) => set('formula', v)} multiline autoCapitalize="none" placeholder="{Quantity} * {Price}" error={err('formula')} />
          <Text variant="label" soft>{t('columns.insertColumn')}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {table.fields.filter((x) => x.id !== fieldId).map((x) => (
              <Chip key={x.id} label={x.name} onPress={() => set('formula', `${draft.formula}{${x.name}}`)} />
            ))}
          </Row>
          <Text variant="label" soft>{t('columns.insertFunction')}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {FORMULA_FUNCTIONS.map((fn) => (
              <Chip key={fn} label={fn} onPress={() => set('formula', `${draft.formula}${fn}(`)} />
            ))}
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            {OPERATORS.map((op) => (
              <Chip key={op} label={op} onPress={() => set('formula', `${draft.formula}${op === ',' || op === '(' || op === ')' ? op : ` ${op} `}`)} />
            ))}
            <Chip label="⌫" onPress={() => set('formula', draft.formula.slice(0, -1))} />
          </Row>
          <FormulaPreviewBox businessId={businessId} tableId={table.id} fieldId={fieldId} formula={draft.formula} />
        </>
      ) : null}

      {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
      <Button label={create.isPending || update.isPending ? t('entry.saving') : t('common.save')} loading={create.isPending || update.isPending} onPress={() => void save()} />
      <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />
      <Text variant="small" color={p.inkSoft}>{editing ? t('columns.typeFixed') : ''}</Text>
    </View>
  )
}

// What the formula gives, asked of the server (the app has no copy of the formula engine) a moment after typing stops.
function FormulaPreviewBox({ businessId, tableId, fieldId, formula }: { businessId: string; tableId: string; fieldId?: string; formula: string }) {
  const { t } = useTranslation()
  const p = usePalette()
  const applied = useDebounced(formula, 600)
  // the answer is kept with the formula it belongs to, so an old answer is never shown for a new formula
  const [answer, setAnswer] = useState<{ formula: string; value: FormulaPreview } | null>(null)

  useEffect(() => {
    if (!applied.trim()) return
    let cancelled = false
    previewFormula(businessId, tableId, { formula: applied, fieldId, mode: 'column' })
      .then((value) => !cancelled && setAnswer({ formula: applied, value }))
      .catch((e) => !cancelled && setAnswer({ formula: applied, value: { ok: false, error: describeError(e, t) } }))
    return () => {
      cancelled = true
    }
  }, [applied, businessId, tableId, fieldId, t])

  if (!formula.trim()) return <Note message={t('columns.formulaHelp')} />
  const result = answer && answer.formula === applied && applied === formula ? answer.value : null
  if (!result) return <Text soft>{t('columns.checking')}</Text>
  if (!result.ok) return <Text color={p.rust}>{result.error}</Text>
  return (
    <View style={{ gap: 2 }}>
      <Note message={`${t('columns.example')}: ${result.value === null ? '—' : String(result.value)}`} />
      {result.explain ? <Text variant="small" soft>{result.explain}</Text> : null}
    </View>
  )
}

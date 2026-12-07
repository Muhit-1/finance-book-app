import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Select } from '@/components/Select'
import { useUndo } from '@/components/Undo'
import { FilterAdder } from '@/components/tables/FilterAdder'
import { filterText } from '@/components/tables/FilterSheet'
import { Button, Chip, ErrorNote, Loading, Note, Row, Screen, SectionTitle, SwitchRow, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { previewRule, useSaveRule, useTables } from '@/lib/api/tables'
import type { EngineTable, RulePreview, RuleConfig } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { formatMoney } from '@/lib/format'
import { amountFields, buildRule, dateFields, emptyRule, MAX_CONDITIONS } from '@/lib/table-design'
import { usePalette } from '@/lib/theme'
import { useDebounced } from '@/lib/useDebounced'

// One "Posts to Cash book" rule: which column holds the amount and the date, money in or out, which rows count
// (conditions), and what the entries are called. A preview from the server says how many rows would post.
export default function RuleScreen() {
  const { id, ruleId } = useLocalSearchParams<{ id: string; ruleId?: string }>()
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: tables, isLoading } = useTables(business?.id)
  const table = tables?.find((x) => x.id === id)
  if (isLoading || !table || !business) return <Loading />
  const rule = ruleId ? table.rules.find((r) => r.id === ruleId) : undefined
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: rule ? t('rules.edit') : t('rules.add') }} />
      <RuleForm key={rule?.id ?? 'new'} businessId={business.id} currency={business.currency} table={table} ruleId={rule?.id} initial={rule ? rule.config : emptyRule(table)} initialEnabled={rule?.enabled ?? true} />
    </Screen>
  )
}

function RuleForm({ businessId, currency, table, ruleId, initial, initialEnabled }: { businessId: string; currency: string; table: EngineTable; ruleId?: string; initial: RuleConfig; initialEnabled: boolean }) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { notify } = useUndo()
  const save = useSaveRule(businessId, table.id)
  const [rule, setRule] = useState<RuleConfig>(initial)
  const [enabled, setEnabled] = useState(initialEnabled)
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const set = <K extends keyof RuleConfig>(key: K, value: RuleConfig[K]) => setRule((r) => ({ ...r, [key]: value }))

  const built = useMemo(() => buildRule(rule, table), [rule, table])
  const errors = !built.ok ? built.errors : {}
  const err = (key: keyof typeof errors) => (submitted && errors[key] ? t(errors[key] as string) : null)

  // how many rows would post, asked of the server shortly after the rule stops changing
  const applied = useDebounced(built.ok ? JSON.stringify(built.config) : '', 600)
  const [answer, setAnswer] = useState<{ key: string; value: RulePreview } | null>(null)
  useEffect(() => {
    if (!applied) return
    let cancelled = false
    previewRule(businessId, table.id, JSON.parse(applied) as RuleConfig)
      .then((value) => !cancelled && setAnswer({ key: applied, value }))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [applied, businessId, table.id])
  const preview = answer && answer.key === applied ? answer.value : null

  async function submit() {
    setSubmitted(true)
    setFailure(null)
    if (!built.ok) return
    try {
      const result = await save.mutateAsync({ id: ruleId, config: built.config, enabled })
      notify(t('rules.saved', { posted: result.changes.posted + result.changes.updated, removed: result.changes.removed }))
      router.back()
    } catch (e) {
      setFailure(e)
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Row>
        <Chip label={t('cashbook.income')} selected={rule.direction === 'IN'} onPress={() => set('direction', 'IN')} />
        <Chip label={t('cashbook.expense')} selected={rule.direction === 'OUT'} onPress={() => set('direction', 'OUT')} />
      </Row>
      <Select<string> label={t('rules.amountColumn')} value={rule.amountFieldId} options={amountFields(table).map((f) => ({ value: f.id, label: f.name }))} onChange={(v) => set('amountFieldId', v)} placeholder={t('columns.chooseColumn')} error={err('amount')} />
      <Select<string>
        label={t('rules.dateColumn')}
        value={rule.dateFieldId ?? ''}
        options={[{ value: '', label: t('rules.dateSavedOption') }, ...dateFields(table).map((f) => ({ value: f.id, label: f.name }))]}
        onChange={(v) => set('dateFieldId', v || null)}
        error={err('date')}
      />
      <TextField label={`${t('rules.category')} (${t('common.optional')})`} value={rule.category} onChangeText={(v) => set('category', v)} maxLength={60} placeholder={t('rules.categoryHint')} error={err('category')} />
      <TextField label={`${t('rules.description')} (${t('common.optional')})`} value={rule.description} onChangeText={(v) => set('description', v)} maxLength={120} placeholder="Order {Order no.} · {Customer}" error={err('description')} />

      <SectionTitle>{t('rules.onlyWhen')}</SectionTitle>
      {rule.conditions.map((c, index) => (
        <Row key={index} style={{ justifyContent: 'space-between' }}>
          <Text style={{ flex: 1 }}>{filterText(c, table.fields, t)}</Text>
          <Button kind="ghost" label={t('common.clear')} onPress={() => set('conditions', rule.conditions.filter((_, i) => i !== index))} />
        </Row>
      ))}
      {rule.conditions.length < MAX_CONDITIONS ? <FilterAdder fields={table.fields} buttonLabel={t('rules.addCondition')} onAdd={(f) => set('conditions', [...rule.conditions, f])} /> : <Text soft>{t('rules.maxConditions')}</Text>}
      {err('conditions') ? <Text color={p.rust}>{err('conditions')}</Text> : null}

      {preview ? (
        <Note message={t('rules.preview', { posting: preview.posting, of: preview.of, total: formatMoney(preview.total, currency) })} />
      ) : null}
      {preview && preview.blocked > 0 ? <Note tone="warn" message={t('rules.blocked', { count: preview.blocked })} /> : null}

      <SwitchRow label={t('rules.enabled')} value={enabled} onValueChange={setEnabled} />
      {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
      <Button label={t('common.save')} loading={save.isPending} onPress={() => void submit()} />
      <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />
    </View>
  )
}

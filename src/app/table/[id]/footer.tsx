import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Select } from '@/components/Select'
import { useUndo } from '@/components/Undo'
import { Button, Card, ErrorNote, Loading, Note, Row, Screen, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useTables, useUpdateTable } from '@/lib/api/tables'
import type { EngineTable, FnKind, FnRow } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { checkFnRows, fnsFor, MAX_FN_ROWS, newFnRow, setFnCell } from '@/lib/table-design'
import { newId } from '@/lib/uuid'

// The totals under a table ("Total", "Average"): each row of them says, column by column, what to show.
export default function Footer() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: tables, isLoading } = useTables(business?.id)
  const table = tables?.find((x) => x.id === id)
  if (isLoading || !table || !business) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('tablex.totals') }} />
      <FooterForm businessId={business.id} table={table} />
    </Screen>
  )
}

function FooterForm({ businessId, table }: { businessId: string; table: EngineTable }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { notify } = useUndo()
  const update = useUpdateTable(businessId)
  const [rows, setRows] = useState<FnRow[]>(table.fnRows ?? [])
  const [problem, setProblem] = useState<string | null>(null)

  const patch = (index: number, next: FnRow) => setRows((r) => r.map((x, i) => (i === index ? next : x)))

  async function save() {
    const invalid = checkFnRows(rows)
    if (invalid) return setProblem(t(invalid))
    setProblem(null)
    try {
      await update.mutateAsync({ id: table.id, fnRows: rows })
      notify(t('common.saved'))
      router.back()
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Text soft>{t('fn.intro')}</Text>
      {rows.map((row, index) => (
        <Card key={row.id}>
          <TextField label={t('fn.label')} value={row.label} onChangeText={(v) => patch(index, { ...row, label: v })} maxLength={40} />
          {table.fields.map((field) => {
            const cell = row.cells[field.id]
            return (
              <View key={field.id} style={{ gap: 4 }}>
                <Select<string>
                  label={field.name}
                  value={cell?.fn ?? ''}
                  options={[{ value: '', label: t('common.none') }, ...fnsFor(field).map((fn) => ({ value: fn, label: t(`fn.fn_${fn}`) }))]}
                  onChange={(v) => patch(index, setFnCell(row, field.id, (v || null) as FnKind | null, cell?.formula ?? ''))}
                />
                {cell?.fn === 'formula' ? <TextField label={t('columns.formula')} value={cell.formula ?? ''} onChangeText={(v) => patch(index, setFnCell(row, field.id, 'formula', v))} autoCapitalize="none" placeholder="SUM({Total}) / 2" /> : null}
              </View>
            )
          })}
          <Button kind="ghost" label={t('fn.removeRow')} onPress={() => setRows((r) => r.filter((_, i) => i !== index))} />
        </Card>
      ))}
      {rows.length < MAX_FN_ROWS ? <Button kind="ghost" label={t('fn.addRow')} onPress={() => setRows((r) => [...r, newFnRow(t('fn.defaultLabel'), `fn${newId().slice(0, 8)}`)])} /> : <Note message={t('fn.max', { count: MAX_FN_ROWS })} />}
      {problem ? <ErrorNote message={problem} /> : null}
      <Row>
        <Button label={t('common.save')} loading={update.isPending} onPress={() => void save()} />
        <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />
      </Row>
    </View>
  )
}

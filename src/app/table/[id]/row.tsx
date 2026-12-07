import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { FieldInput } from '@/components/tables/FieldInput'
import { useUndo } from '@/components/Undo'
import { Button, Card, EmptyState, ErrorNote, Loading, Note, Screen, SectionTitle, Text } from '@/components/ui'
import { ApiError, describeError } from '@/lib/api/client'
import { useDeleteRow, useTables } from '@/lib/api/tables'
import type { EngineRow, EngineRows } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { useOffline } from '@/lib/offline/OfflineProvider'
import { valueText } from '@/lib/table-cards'
import {
  buildRowValues,
  draftFromRow,
  editableFields,
  emptyDraft,
  isDerived,
  type DraftValue,
  type RowDraft,
} from '@/lib/table-form'
import { space } from '@/lib/theme'

// Add a row to a table, or change one. Only the columns that changed are sent, together with the row's version:
// if someone else changed the row meanwhile the server says so instead of overwriting their work.
export default function RowScreen() {
  const { id, rowId, copyOf, beforeRowId, afterRowId } = useLocalSearchParams<{ id: string; rowId?: string; copyOf?: string; beforeRowId?: string; afterRowId?: string }>()
  const { t } = useTranslation()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { business } = useBusiness()
  const { data: tables, isLoading } = useTables(business?.id)
  const table = tables?.find((x) => x.id === id)

  // the row comes from the list the person just left (there is no single-row request)
  const original = useMemo<EngineRow | undefined>(() => {
    const wanted = rowId ?? copyOf
    if (!wanted || !business) return undefined
    for (const [, data] of queryClient.getQueriesData<InfiniteData<EngineRows>>({
      queryKey: ['table-rows', business.id, id],
    })) {
      const hit = data?.pages.flatMap((page) => page.rows).find((r) => r.id === wanted)
      if (hit) return hit
    }
    return undefined
  }, [queryClient, business, id, rowId, copyOf])

  if (isLoading || !business) return <Loading />
  if (!table || ((rowId || copyOf) && !original))
    return (
      <Screen>
        <EmptyState
          title={t('rows.notFound')}
          body={t('rows.notFoundBody')}
          action={<Button label={t('common.back')} onPress={() => router.back()} />}
        />
      </Screen>
    )
  return (
    <RowForm
      key={`${rowId ? 'edit' : copyOf ? 'copy' : 'new'}-${original?.id ?? ''}-${beforeRowId ?? afterRowId ?? ''}`}
      businessId={business.id}
      currency={business.currency}
      table={table}
      original={rowId ? original : undefined}
      copyFrom={rowId ? undefined : original}
      beforeRowId={beforeRowId}
      afterRowId={afterRowId}
    />
  )
}

function RowForm({
  businessId,
  currency,
  table,
  original,
  copyFrom,
  beforeRowId,
  afterRowId,
}: {
  businessId: string
  currency: string
  table: NonNullable<ReturnType<typeof useTables>['data']>[number]
  original?: EngineRow
  // a new row that starts as a copy of this one
  copyFrom?: EngineRow
  // a new row goes above or below this row (otherwise at the end)
  beforeRowId?: string
  afterRowId?: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const offline = useOffline()
  const { deleteWithUndo, notify } = useUndo()
  const remove = useDeleteRow(businessId, table.id)
  const [draft, setDraft] = useState<RowDraft>(() => (original ? draftFromRow(table, original) : copyFrom ? draftFromRow(table, copyFrom) : emptyDraft(table)))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const editing = Boolean(original)
  const readOnly = !table.canEdit

  const set = (fieldId: string, value: DraftValue) => setDraft((d) => ({ ...d, [fieldId]: value }))

  async function save() {
    setFailure(null)
    const built = buildRowValues(table, draft, original)
    if (!built.ok) return setErrors(built.errors)
    setErrors({})
    if (editing && built.changed === 0) return router.back()
    if (!editing && built.changed === 0) return setFailure(new ApiError(t('rows.fillSomething'), 400, 'http_400'))
    setSaving(true)
    try {
      const { queued } = original
        ? await offline.submit({
            kind: 'row.update',
            businessId,
            tableId: table.id,
            rowId: original.id,
            values: built.values,
            version: original.version,
          })
        : await offline.submit({ kind: 'row.create', businessId, tableId: table.id, values: built.values, ...(beforeRowId ? { beforeRowId } : {}), ...(afterRowId ? { afterRowId } : {}) })
      notify(queued ? t('entry.queued') : editing ? t('rows.updated') : t('rows.saved'))
      router.back()
    } catch (e) {
      setFailure(e)
    } finally {
      setSaving(false)
    }
  }

  async function askDelete() {
    if (!original) return
    const yes = await confirm({
      title: t('rows.deleteAsk'),
      message: t('rows.deleteBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    })
    if (!yes) return
    deleteWithUndo({
      id: original.id,
      message: t('rows.deleted'),
      commit: () => remove.mutateAsync(original.id),
      onFailed: (e) => notify(describeError(e, t)),
    })
    router.back()
  }

  const stale = failure instanceof ApiError && failure.status === 409
  const derived = original ? table.fields.filter(isDerived) : []

  return (
    <Screen>
      <Stack.Screen
        options={{ headerShown: true, title: editing ? `${table.name} #${original?.number}` : table.name }}
      />
      {readOnly ? <Note message={t('tables.readOnly')} /> : null}

      {editableFields(table).map((field) =>
        readOnly ? (
          <View key={field.id} style={{ gap: 2 }}>
            <Text variant="label" soft>
              {field.name}
            </Text>
            <Text>
              {original
                ? valueText(field, original.cells[field.id]?.v ?? original.values[field.id], currency) || '—'
                : '—'}
            </Text>
          </View>
        ) : (
          <FieldInput
            key={field.id}
            field={field}
            value={draft[field.id]}
            onChange={(v) => set(field.id, v)}
            error={errors[field.id] ? t(errors[field.id]) : null}
          />
        ),
      )}

      {derived.length > 0 ? (
        <>
          <SectionTitle>{t('rows.workedOut')}</SectionTitle>
          <Card>
            {derived.map((field) => {
              const cell = original?.cells[field.id]
              return (
                <View key={field.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                  <Text soft>{field.name}</Text>
                  <Text style={{ flexShrink: 1, textAlign: 'right' }}>
                    {cell?.e ? cell.e : valueText(field, cell?.v, currency) || '—'}
                  </Text>
                </View>
              )
            })}
          </Card>
        </>
      ) : null}

      {stale ? (
        <Note tone="warn" message={t('rows.stale')} />
      ) : failure ? (
        <ErrorNote message={describeError(failure, t)} />
      ) : null}
      {readOnly ? null : (
        <Button label={saving ? t('entry.saving') : t('common.save')} loading={saving} onPress={() => void save()} />
      )}
      <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />
      {editing ? (
        <Button
          kind="ghost"
          label={t('activity.rowHistory')}
          onPress={() =>
            router.push({ pathname: '/table/[id]/history', params: { id: table.id, rowId: original?.id } })
          }
        />
      ) : null}
      {editing && !readOnly ? <Button kind="danger" label={t('rows.delete')} onPress={() => void askDelete()} /> : null}
    </Screen>
  )
}

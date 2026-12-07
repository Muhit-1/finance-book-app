import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useUndo } from '@/components/Undo'
import { Button, Card, EmptyState, ErrorNote, Loading, Note, Row, Screen, SectionTitle, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useRestoreFromTrash, useTrash, type TrashItem } from '@/lib/api/trust'
import { useBusiness } from '@/lib/BusinessContext'
import { ago } from '@/lib/format'

// What was deleted in the last 30 days (tables, columns, rows), with a way back.
export default function Trash() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data, isLoading, error, refetch } = useTrash(business?.id)
  const restore = useRestoreFromTrash(business?.id)

  const when = (iso: string) => {
    const a = ago(iso)
    return a === 'today' ? t('trash.today') : a === 'yesterday' ? t('trash.yesterday') : t('trash.daysAgo', { count: a })
  }

  function bringBack(item: TrashItem, what: string) {
    restore.mutate(item, {
      onSuccess: () => notify(t('trash.restored', { what })),
      onError: (e) => notify(describeError(e, t)),
    })
  }

  if (isLoading || !business) return <Loading />
  const empty = data && data.tables.length + data.fields.length + data.rows.length === 0
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('trash.title') }} />
      <Note message={t('trash.intro', { days: data?.days ?? 30 })} />
      {error ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {empty ? <EmptyState title={t('trash.empty')} /> : null}
      {data && data.tables.length > 0 ? <SectionTitle>{t('trash.tables')}</SectionTitle> : null}
      {data?.tables.map((x) => (
        <TrashCard key={x.id} title={x.name} hint={when(x.deletedAt)} busy={restore.isPending} onRestore={() => bringBack({ kind: 'table', id: x.id }, x.name)} />
      ))}
      {data && data.fields.length > 0 ? <SectionTitle>{t('trash.columns')}</SectionTitle> : null}
      {data?.fields.map((x) => (
        <TrashCard key={x.id} title={x.name} hint={`${t('trash.inTable', { name: x.tableName })} · ${when(x.deletedAt)}`} busy={restore.isPending} onRestore={() => bringBack({ kind: 'field', id: x.id, tableId: x.tableId }, x.name)} />
      ))}
      {data && data.rows.length > 0 ? <SectionTitle>{t('trash.rows')}</SectionTitle> : null}
      {data?.rows.map((x) => (
        <TrashCard
          key={x.id}
          title={x.preview || t('trash.rowNumber', { n: x.number })}
          hint={`${t('trash.rowOf', { n: x.number, name: x.tableName })} · ${when(x.deletedAt)}`}
          busy={restore.isPending}
          onRestore={() => bringBack({ kind: 'row', id: x.id, tableId: x.tableId }, t('trash.rowNumber', { n: x.number }))}
        />
      ))}
    </Screen>
  )
}

function TrashCard({ title, hint, busy, onRestore }: { title: string; hint: string; busy: boolean; onRestore: () => void }) {
  const { t } = useTranslation()
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
        <Button kind="ghost" label={t('trash.restore')} disabled={busy} onPress={onRestore} />
      </Row>
      <Text variant="small" soft numberOfLines={2}>{hint}</Text>
    </Card>
  )
}

import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'
import { useUndo } from '@/components/Undo'
import { Button, Card, EmptyState, Loading, Pill, Row, Screen, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useDeleteField, useTables } from '@/lib/api/tables'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'

// The columns of a table: change one, add one, take one away (it can be brought back for a few seconds).
export default function Columns() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const router = useRouter()
  const { business } = useBusiness()
  const { deleteWithUndo, hidden, notify } = useUndo()
  const { data: tables, isLoading } = useTables(business?.id)
  const remove = useDeleteField(business?.id, id)
  const table = tables?.find((x) => x.id === id)

  if (isLoading || !table) return <Loading />

  async function askDelete(fieldId: string, name: string) {
    const yes = await confirm({ title: t('columns.deleteAsk', { name }), message: t('columns.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    deleteWithUndo({ id: fieldId, message: t('columns.deleted'), commit: () => remove.mutateAsync(fieldId), onFailed: (e) => notify(describeError(e, t)) })
  }

  const fields = table.fields.filter((f) => !hidden.has(f.id))
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('tablex.columns') }} />
      {fields.length === 0 ? <EmptyState title={t('columns.empty')} /> : null}
      {fields.map((field) => (
        <Pressable key={field.id} accessibilityRole="button" accessibilityLabel={field.name} disabled={field.locked} onPress={() => router.push({ pathname: '/table/[id]/column', params: { id: table.id, fieldId: field.id } })}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{field.name}</Text>
              <Pill label={t(`columns.type_${field.type}`)} tone={field.locked ? 'warn' : 'plain'} />
            </Row>
            {field.locked ? <Text variant="small" soft>{t('columns.locked')}</Text> : (
              <Row>
                <Button kind="ghost" label={t('common.edit')} onPress={() => router.push({ pathname: '/table/[id]/column', params: { id: table.id, fieldId: field.id } })} />
                <Button kind="ghost" label={t('columnlook.open')} onPress={() => router.push({ pathname: '/table/[id]/column-look', params: { id: table.id, fieldId: field.id } })} />
                <Button kind="ghost" label={t('common.delete')} onPress={() => void askDelete(field.id, field.name)} />
              </Row>
            )}
          </Card>
        </Pressable>
      ))}
      <Button label={t('columns.add')} onPress={() => router.push({ pathname: '/table/[id]/column', params: { id: table.id } })} />
    </Screen>
  )
}

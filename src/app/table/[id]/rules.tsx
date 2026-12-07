import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Button, Card, EmptyState, Loading, Pill, Row, Screen, SwitchRow, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useDeleteRule, useSaveRule, useTables } from '@/lib/api/tables'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { MAX_RULES } from '@/lib/table-design'
import { useUndo } from '@/components/Undo'

// The "Posts to Cash book" rules of a table: which rows put their money in the Cash book. Switch one off and
// its entries leave the Cash book; switch it on and they come back. The server does it in one step.
export default function Rules() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const router = useRouter()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data: tables, isLoading } = useTables(business?.id)
  const save = useSaveRule(business?.id, id)
  const remove = useDeleteRule(business?.id, id)
  const table = tables?.find((x) => x.id === id)
  if (isLoading || !table) return <Loading />

  const name = (fieldId: string) => table.fields.find((f) => f.id === fieldId)?.name ?? '?'

  async function toggle(ruleId: string, enabled: boolean) {
    try {
      const result = await save.mutateAsync({ id: ruleId, enabled })
      notify(t('rules.toggled', { posted: result.changes.posted, removed: result.changes.removed }))
    } catch (e) {
      notify(describeError(e, t))
    }
  }

  async function askDelete(ruleId: string) {
    const yes = await confirm({ title: t('rules.deleteAsk'), message: t('rules.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      const result = await remove.mutateAsync(ruleId)
      notify(t('rules.deleted', { count: result.removed }))
    } catch (e) {
      notify(describeError(e, t))
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('posting.title') }} />
      <Text soft>{t('rules.intro')}</Text>
      {table.rules.length === 0 ? <EmptyState title={t('rules.empty')} /> : null}
      {table.rules.map((rule) => (
        <Card key={rule.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">{rule.config.direction === 'IN' ? t('cashbook.income') : t('cashbook.expense')}</Text>
            <Pill label={rule.enabled ? t('rules.on') : t('rules.off')} tone={rule.enabled ? 'good' : 'plain'} />
          </Row>
          <Text>{t('rules.amountFrom', { name: name(rule.config.amountFieldId) })}</Text>
          <Text variant="small" soft>{rule.config.dateFieldId ? t('rules.dateFrom', { name: name(rule.config.dateFieldId) }) : t('rules.dateSaved')}</Text>
          {rule.config.conditions.length > 0 ? <Text variant="small" soft>{t('rules.conditionsCount', { count: rule.config.conditions.length })}</Text> : null}
          <SwitchRow label={t('rules.enabled')} value={rule.enabled} onValueChange={(v) => void toggle(rule.id, v)} />
          <Row>
            <Button kind="ghost" label={t('common.edit')} onPress={() => router.push({ pathname: '/table/[id]/rule', params: { id: table.id, ruleId: rule.id } })} />
            <Button kind="ghost" label={t('common.delete')} onPress={() => void askDelete(rule.id)} />
          </Row>
        </Card>
      ))}
      {table.rules.length < MAX_RULES ? <Button label={t('rules.add')} onPress={() => router.push({ pathname: '/table/[id]/rule', params: { id: table.id } })} /> : <Text soft>{t('rules.max', { count: MAX_RULES })}</Text>}
    </Screen>
  )
}

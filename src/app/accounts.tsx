import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { Button, Card, EmptyState, ErrorNote, Loading, Money, Note, Row, Screen, Text, TextField } from '@/components/ui'
import { useAccounts, useCreateAccount, useDeleteAccount, useRenameAccount } from '@/lib/api/accounts'
import { describeError } from '@/lib/api/client'
import type { Account } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { usePalette } from '@/lib/theme'

// A business can keep several cash books ("Cash", "Bank"), each with its own entries and balance.
export default function Accounts() {
  const { t } = useTranslation()
  const p = usePalette()
  const { business } = useBusiness()
  const { data, error, isLoading, refetch } = useAccounts(business?.id)
  const create = useCreateAccount(business?.id)
  const rename = useRenameAccount(business?.id)
  const remove = useDeleteAccount(business?.id)
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  function open(target: Account | 'new') {
    setProblem(null)
    setEditing(target)
    setName(target === 'new' ? '' : target.name)
  }

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) return setProblem(t('accounts.nameRequired'))
    try {
      if (editing === 'new') await create.mutateAsync(trimmed)
      else if (editing) await rename.mutateAsync({ id: editing.id, name: trimmed })
      setEditing(null)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function askDelete(account: Account) {
    const yes = await confirm({ title: t('accounts.deleteAsk', { name: account.name }), message: t('accounts.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await remove.mutateAsync(account.id)
      setEditing(null)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  if (isLoading) return <Loading />
  const currency = business?.currency ?? 'BDT'
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('accounts.title') }} />
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data && data.length === 0 ? <EmptyState title={t('accounts.empty')} /> : null}
      {(data ?? []).map((a) => (
        <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.name} onPress={() => open(a)}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{a.name}</Text>
              <Money value={a.balance} currency={currency} tone={a.balance < 0 ? 'out' : 'plain'} />
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              <Money value={a.totalIncome} currency={currency} tone="in" variant="small" />
              <Money value={-a.totalExpense} currency={currency} tone="out" variant="small" />
            </Row>
            <Text variant="small" color={p.stamp}>{t('common.edit')}</Text>
          </Card>
        </Pressable>
      ))}
      <Button label={t('accounts.add')} onPress={() => open('new')} />

      <Sheet visible={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('accounts.add') : t('accounts.edit')}>
        <TextField label={t('accounts.name')} value={name} onChangeText={setName} maxLength={120} autoFocus />
        {editing && editing !== 'new' ? <Note message={t('accounts.deleteHint')} /> : null}
        {problem ? <ErrorNote message={problem} /> : null}
        <Button label={t('common.save')} loading={create.isPending || rename.isPending} onPress={() => void save()} />
        {editing && editing !== 'new' ? <Button kind="danger" label={t('common.delete')} onPress={() => void askDelete(editing)} /> : null}
      </Sheet>
    </Screen>
  )
}

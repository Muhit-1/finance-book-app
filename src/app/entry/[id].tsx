import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EntryForm } from '@/components/EntryForm'
import { useUndo } from '@/components/Undo'
import { Button, Card, ErrorNote, Loading, Money, Note, Screen, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useDeleteEntry, useEntry } from '@/lib/api/entries'
import { openReceipt } from '@/lib/api/receipt'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { formatDay } from '@/lib/format'

// One entry: change it, delete it (with a few seconds to undo), open its receipt. An entry that an invoice or a
// table posted is shown but not editable here: it changes where it came from.
export default function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const router = useRouter()
  const { business } = useBusiness()
  const { data: entry, error, isLoading, refetch } = useEntry(business?.id, id)
  const remove = useDeleteEntry(business?.id)
  const { deleteWithUndo, notify } = useUndo()
  const [receiptError, setReceiptError] = useState<string | null>(null)

  if (isLoading) return <Loading />
  if (error || !entry || !business) {
    return (
      <Screen>
        <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
      </Screen>
    )
  }

  async function openFile() {
    setReceiptError(null)
    try {
      await openReceipt(business!.id, entry!.id, entry!.receiptFileName ?? 'receipt')
    } catch (e) {
      setReceiptError(describeError(e, t))
    }
  }

  async function askDelete() {
    const yes = await confirm({ title: t('entry.deleteAsk'), message: t('entry.deleteAskBody'), confirmLabel: t('entry.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    deleteWithUndo({
      id: entry!.id,
      message: t('entry.deleted'),
      commit: () => remove.mutateAsync(entry!.id),
      onFailed: (e) => notify(describeError(e, t)),
    })
    router.back()
  }

  const locked = Boolean(entry.invoiceId || entry.ruleId)
  if (locked) {
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: true, title: t('entry.titleEdit') }} />
        <Card>
          <Text variant="heading">{entry.memo || entry.category?.name || t('cashbook.uncategorized')}</Text>
          <Money value={entry.type === 'INCOME' ? entry.amount : -entry.amount} currency={business.currency} tone={entry.type === 'INCOME' ? 'in' : 'out'} variant="heading" />
          <Text soft>{formatDay(entry.date)}</Text>
        </Card>
        <Note tone="warn" message={entry.invoiceId ? t('entry.lockedInvoice') : t('entry.lockedTable', { name: entry.source?.tableName ?? '' })} />
        {entry.source ? <Button kind="ghost" label={t('entry.openSource')} onPress={() => router.push({ pathname: '/table/[id]', params: { id: entry.source!.tableId } })} /> : null}
        {entry.invoiceId ? <Button kind="ghost" label={t('entry.openInvoice')} onPress={() => router.push({ pathname: '/invoices/[id]', params: { id: entry.invoiceId! } })} /> : null}
      </Screen>
    )
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('entry.titleEdit') }} />
      <EntryForm
        initial={entry}
        footer={
          <>
            {entry.receiptFileName ? <Button kind="ghost" label={t('entry.openReceipt')} onPress={() => void openFile()} /> : null}
            {receiptError ? <ErrorNote message={receiptError} /> : null}
            <Button kind="danger" label={t('entry.delete')} onPress={() => void askDelete()} />
          </>
        }
      />
    </>
  )
}

import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, ErrorNote, Loading, Money, Note, Pill, Row, Screen, Text } from '@/components/ui'
import { api, describeError } from '@/lib/api/client'
import { useDeleteInvoice, useInvoice, usePostingConfig, useUpdateInvoiceStatus } from '@/lib/api/invoices'
import type { InvoiceStatus } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { shareBytes } from '@/lib/files'
import { formatDay } from '@/lib/format'
import { isInvoiceDeletable, isInvoiceEditable, itemAmount, NEXT_STATUSES, STATUS_TONE } from '@/lib/invoices'
import { space, usePalette } from '@/lib/theme'

export default function InvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data: invoice, error, isLoading, refetch } = useInvoice(business?.id, id)
  const { data: posting } = usePostingConfig(business?.id)
  const setStatus = useUpdateInvoiceStatus(business?.id)
  const remove = useDeleteInvoice(business?.id)
  const [problem, setProblem] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)

  if (isLoading) return <Loading />
  if (error || !invoice || !business) {
    return (
      <Screen>
        <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
      </Screen>
    )
  }
  const currency = business.currency

  async function changeStatus(status: InvoiceStatus) {
    setProblem(null)
    try {
      await setStatus.mutateAsync({ id: invoice!.id, status })
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function sharePdf() {
    setProblem(null)
    setSharing(true)
    try {
      const { bytes } = await api.getBytes(`/businesses/${business!.id}/invoices/${invoice!.id}/pdf`)
      await shareBytes(bytes, `invoice-${invoice!.number}.pdf`, 'application/pdf')
    } catch (e) {
      setProblem(describeError(e, t))
    } finally {
      setSharing(false)
    }
  }

  async function askDelete() {
    const yes = await confirm({ title: t('invoices.deleteAsk', { number: invoice!.number }), message: t('invoices.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await remove.mutateAsync(invoice!.id)
      notify(t('invoices.deleted'))
      router.back()
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  const next = NEXT_STATUSES[invoice.status]
  const postsNow = Boolean(posting?.invoices.on && posting.invoices.when.includes(invoice.status))
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: `#${invoice.number}` }} />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="title">#{invoice.number}</Text>
          <Pill label={t(`invoices.status_${invoice.status}`)} tone={STATUS_TONE[invoice.status]} />
        </Row>
        <Text variant="heading">{invoice.client.name}</Text>
        <Text soft>{invoice.client.address}</Text>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="small" soft>{t('invoices.issueDate')} {formatDay(invoice.issueDate)}</Text>
          <Text variant="small" soft>{t('invoices.due')} {formatDay(invoice.dueDate)}</Text>
        </Row>
        <Text variant="small" soft>{invoice.terms}</Text>
      </Card>

      <Card>
        {(invoice.items ?? []).map((item, index) => (
          <View key={item.id ?? index} style={{ gap: 2 }}>
            <Text>{item.description}</Text>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="small" soft>{item.quantity} × {item.rate}</Text>
              <Money value={item.amount ?? itemAmount(item.quantity, item.rate)} currency={currency} variant="small" />
            </Row>
          </View>
        ))}
        <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: p.line, paddingTop: space.sm }}>
          <Text variant="label">{t('invoices.total')}</Text>
          <Money value={invoice.total} currency={currency} variant="heading" />
        </Row>
      </Card>

      {next.length > 0 ? (
        <View style={{ gap: space.xs }}>
          <Text variant="label" soft>{t('invoices.moveTo')}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {next.map((s) => (
              <Chip key={s} label={t(`invoices.status_${s}`)} onPress={() => void changeStatus(s)} />
            ))}
          </Row>
        </View>
      ) : null}
      {postsNow ? <Note message={t('invoices.inCashbook')} /> : null}
      {problem ? <ErrorNote message={problem} /> : null}

      <Button label={sharing ? t('invoices.preparing') : t('invoices.sharePdf')} loading={sharing} onPress={() => void sharePdf()} />
      {isInvoiceEditable(invoice.status) ? <Button kind="ghost" label={t('common.edit')} onPress={() => router.push({ pathname: '/invoices/form', params: { id: invoice.id } })} /> : <Note message={t('invoices.lockedNote')} />}
      {isInvoiceDeletable(invoice.status) ? <Button kind="danger" label={t('common.delete')} onPress={() => void askDelete()} /> : null}
    </Screen>
  )
}

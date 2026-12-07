import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { ClientSheet } from '@/components/ClientSheet'
import { InvoicePreview } from '@/components/InvoicePreview'
import { Select } from '@/components/Select'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, ErrorNote, Loading, Money, Note, Row, Screen, Text, TextField } from '@/components/ui'
import { isOwner } from '@/lib/access'
import { describeError } from '@/lib/api/client'
import { useClients, useCreateInvoice, useInvoice, useNextInvoiceNumber, useUpdateInvoice } from '@/lib/api/invoices'
import { useBusinessDetail, useUpdateBusiness } from '@/lib/api/settings'
import type { Business, Client, Invoice } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { todayIso } from '@/lib/format'
import { buildInvoiceBody, EMPTY_ITEM, invoiceFormFrom, itemAmount, MAX_ITEMS, newInvoiceForm, type InvoiceFormState } from '@/lib/invoices'
import { PAYMENT_LABELS, previewLines, samePayment, type PaymentDetails } from '@/lib/invoice-preview'
import { space, usePalette } from '@/lib/theme'

const paymentOf = (b: Business): PaymentDetails => ({
  accountName: b.bankAccountName ?? '',
  accountNumber: b.bankAccountNumber ?? '',
  routingNumber: b.bankRoutingNumber ?? '',
  swiftCode: b.bankSwiftCode ?? '',
  branch: b.bankBranch ?? '',
})

const plain = (text: string) => Number(text.replace(/,/g, '')) || 0

// New invoice, or a draft being changed. Two views of one form: the details you type, and the invoice as it will print,
// which follows every key. Only a draft can change; the number is given by the server unless set here.
export default function InvoiceFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: clients, isLoading: clientsLoading } = useClients(business?.id)
  const { data: invoice, isLoading: invoiceLoading } = useInvoice(id ? business?.id : undefined, id)
  const { data: next, isLoading: numberLoading } = useNextInvoiceNumber(id ? undefined : business?.id)
  const { data: detail, isLoading: detailLoading } = useBusinessDetail(business?.id)

  if (!business || clientsLoading || detailLoading || (id && invoiceLoading) || (!id && numberLoading)) return <Loading />
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: id ? t('invoices.edit') : t('invoices.new') }} />
      <InvoiceForm
        business={{ ...business, ...(detail ?? {}) }}
        owner={isOwner(business.access)}
        clients={clients ?? []}
        invoice={invoice}
        defaultNumber={next?.number}
      />
    </>
  )
}

function InvoiceForm({ business, owner, clients, invoice, defaultNumber }: { business: Business; owner: boolean; clients: Client[]; invoice?: Invoice; defaultNumber?: string }) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { notify } = useUndo()
  const create = useCreateInvoice(business.id)
  const update = useUpdateInvoice(business.id)
  const updateBusiness = useUpdateBusiness(business.id)
  const editing = Boolean(invoice)
  const currency = business.currency
  const [view, setView] = useState<'form' | 'preview'>('form')
  const [form, setForm] = useState<InvoiceFormState>(() => (invoice ? invoiceFormFrom(invoice) : newInvoiceForm(todayIso(), defaultNumber ?? '', business.defaultTerms || t('invoices.defaultTerms'))))
  const saved = useMemo(() => paymentOf(business), [business])
  const [payment, setPayment] = useState<PaymentDetails>(saved)
  const [showPayment, setShowPayment] = useState(false)
  const [addingClient, setAddingClient] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  const built = useMemo(() => buildInvoiceBody(form), [form])
  const errors = !built.ok ? built.errors : {}
  const err = (key: string | undefined) => (submitted && key ? t(key) : null)
  const paymentChanged = !samePayment(payment, saved)
  const preview = useMemo(() => previewLines(form.items.map((i) => ({ description: i.description, quantity: String(plain(i.quantity)), rate: String(plain(i.rate)) }))), [form.items])
  const client = clients.find((c) => c.id === form.clientId) ?? null

  const set = <K extends keyof InvoiceFormState>(key: K, value: InvoiceFormState[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setItem = (index: number, patch: Partial<InvoiceFormState['items'][number]>) => setForm((f) => ({ ...f, items: f.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) }))

  async function save() {
    setSubmitted(true)
    setFailure(null)
    if (!built.ok) {
      // the problems are in the form: show it
      setView('form')
      return
    }
    try {
      // the payment details belong to the business: only its owner changes them, and they are saved first
      if (owner && paymentChanged) {
        await updateBusiness.mutateAsync({
          bankAccountName: payment.accountName.trim() || null,
          bankAccountNumber: payment.accountNumber.trim() || null,
          bankRoutingNumber: payment.routingNumber.trim() || null,
          bankSwiftCode: payment.swiftCode.trim() || null,
          bankBranch: payment.branch.trim() || null,
        })
      }
      const done = editing && invoice ? await update.mutateAsync({ id: invoice.id, ...built.body }) : await create.mutateAsync(built.body)
      notify(t('common.saved'))
      router.replace({ pathname: '/invoices/[id]', params: { id: done.id } })
    } catch (e) {
      setFailure(e)
    }
  }

  const busy = create.isPending || update.isPending || updateBusiness.isPending
  return (
    <Screen>
      <View accessibilityRole="tablist" accessibilityLabel={t('invoices.viewTabs')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip label={t('invoices.formTab')} selected={view === 'form'} onPress={() => setView('form')} />
        <Chip label={t('invoices.previewTab')} selected={view === 'preview'} onPress={() => setView('preview')} />
      </View>

      {view === 'preview' ? (
        <InvoicePreview
          business={business}
          client={client}
          number={form.number || defaultNumber || ''}
          issueDate={form.issueDate}
          dueDate={form.dueDate}
          terms={form.terms}
          items={preview.lines}
          subtotal={preview.subtotal}
          currency={currency}
          payment={payment}
        />
      ) : (
        <>
          <Select label={t('invoices.client')} value={form.clientId} options={clients.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => set('clientId', v)} placeholder={t('invoices.selectClient')} error={err(errors.clientId)} />
          <Button kind="ghost" label={clients.length === 0 ? t('invoices.addClient') : t('invoices.newClient')} onPress={() => setAddingClient(true)} />
          <TextField label={t('invoices.number')} value={form.number} onChangeText={(v) => set('number', v)} placeholder={t('invoices.numberHint')} maxLength={50} error={err(errors.number)} autoCapitalize="none" />
          <TextField label={t('invoices.issueDate')} value={form.issueDate} onChangeText={(v) => set('issueDate', v)} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={err(errors.issueDate)} />
          <TextField label={t('invoices.dueDate')} value={form.dueDate} onChangeText={(v) => set('dueDate', v)} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={err(errors.dueDate)} />
          <TextField label={t('invoices.terms')} value={form.terms} onChangeText={(v) => set('terms', v)} maxLength={5000} multiline error={err(errors.terms)} />

          <Text variant="label" soft>{t('invoices.items')}</Text>
          {form.items.map((item, index) => {
            const problems = submitted ? errors.item?.[index] : undefined
            const amount = itemAmount(plain(item.quantity), plain(item.rate))
            return (
              <Card key={index}>
                <TextField label={t('invoices.description')} value={item.description} onChangeText={(v) => setItem(index, { description: v })} maxLength={1000} error={problems?.description ? t(problems.description) : null} />
                <Row>
                  <View style={{ flex: 1 }}>
                    <TextField label={t('invoices.quantity')} value={item.quantity} onChangeText={(v) => setItem(index, { quantity: v })} keyboardType="decimal-pad" error={problems?.quantity ? t(problems.quantity) : null} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField label={t('invoices.rate')} value={item.rate} onChangeText={(v) => setItem(index, { rate: v })} keyboardType="decimal-pad" placeholder="0.00" error={problems?.rate ? t(problems.rate) : null} />
                  </View>
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Money value={amount} currency={currency} variant="small" />
                  {form.items.length > 1 ? <Button kind="ghost" label={t('invoices.removeLine')} onPress={() => set('items', form.items.filter((_, i) => i !== index))} /> : null}
                </Row>
              </Card>
            )
          })}
          {form.items.length < MAX_ITEMS ? <Button kind="ghost" label={t('invoices.addLine')} onPress={() => set('items', [...form.items, { ...EMPTY_ITEM }])} /> : null}
          {err(errors.items) ? <Text color={p.rust}>{err(errors.items)}</Text> : null}

          <Row style={{ justifyContent: 'space-between', paddingVertical: space.sm }}>
            <Text variant="label">{t('invoices.subtotal')}</Text>
            <Money value={preview.subtotal} currency={currency} variant="heading" />
          </Row>

          <Button kind="ghost" label={showPayment ? t('invoices.hidePayment') : t('invoices.showPayment')} onPress={() => setShowPayment((v) => !v)} />
          {showPayment ? (
            <Card>
              <Text variant="label">{t('invoices.paymentTitle')}</Text>
              {PAYMENT_LABELS.map(({ key, label }) => (
                <TextField key={key} label={label} value={payment[key]} onChangeText={(v) => setPayment((d) => ({ ...d, [key]: v }))} maxLength={100} editable={owner} autoCapitalize={key === 'swiftCode' ? 'characters' : 'none'} />
              ))}
              <Note message={owner ? (paymentChanged ? t('invoices.paymentChangedNote') : t('invoices.paymentOwnerNote')) : t('invoices.paymentViewerNote')} />
            </Card>
          ) : null}
        </>
      )}

      {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
      <Button label={busy ? t('entry.saving') : editing ? t('entry.saveChanges') : t('invoices.create')} loading={busy} onPress={() => void save()} />
      <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />

      <ClientSheet visible={addingClient} onClose={() => setAddingClient(false)} businessId={business.id} onCreated={(c) => set('clientId', c.id)} />
    </Screen>
  )
}

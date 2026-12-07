import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { describeError } from '@/lib/api/client'
import { scanInvoice, useUploadReceipt, type PickedFile } from '@/lib/api/entries'
import { useCategories, useHome } from '@/lib/api/hooks'
import type { Transaction } from '@/lib/api/types'
import { AMOUNT_TYPES, appendCalculationToMemo, boxKey, isListType, MAX_LIST_BOXES, previewAmount, type AmountType } from '@/lib/calc'
import { useBusiness } from '@/lib/BusinessContext'
import { boxesFor, buildEntryBody, emptyEntryForm, entryFormFromTransaction, type EntryErrors, type EntryFormState } from '@/lib/entry-form'
import { addDays, formatAmount, formatDay, isIsoDay, todayIso } from '@/lib/format'
import { useOffline } from '@/lib/offline/OfflineProvider'
import { chooseImage, choosePdf, prepareShared, takePhoto, type PickResult } from '@/lib/pick'
import { readSharedParams, type SharedParams } from '@/lib/share-intake'
import { space, usePalette } from '@/lib/theme'
import { Select } from './Select'
import { useUndo } from './Undo'
import { Button, Chip, ErrorNote, Loading, Note, Row, Screen, Text, TextField } from './ui'

// Add or change one Cash book entry: amount first, in or out, category, date (today by default), a few words.
// The amount can be typed, or worked out from named boxes ("Amount type"): the server works it out again and
// keeps its own answer. An entry saved with no connection waits on the phone and is sent later.
export function EntryForm({ initial, onSaved, footer }: { initial?: Transaction; onSaved?: () => void; footer?: ReactNode }) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { notify } = useUndo()
  const { business } = useBusiness()
  const { data: home } = useHome(business?.id)
  const { data: categories } = useCategories(business?.id)
  const offline = useOffline()
  const upload = useUploadReceipt(business?.id)
  const editing = Boolean(initial)
  const accountId = initial?.accountId ?? home?.accounts[0]?.id ?? ''

  const [form, setForm] = useState<EntryFormState>(() => (initial ? entryFormFromTransaction(initial) : emptyEntryForm(accountId)))
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [receipt, setReceipt] = useState<PickedFile | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanNote, setScanNote] = useState<string | null>(null)
  // a picture or PDF shared from another app arrives as screen parameters
  const sharedParams = useLocalSearchParams<SharedParams>()
  const shared = useMemo(() => (initial ? null : readSharedParams(sharedParams)), [initial, sharedParams])

  const wasCalculated = Boolean(initial?.amountType && initial.amountType !== 'FIXED')
  const built = useMemo(() => buildEntryBody({ ...form, accountId: form.accountId || accountId }, { editing, wasCalculated }), [form, accountId, editing, wasCalculated])
  const errors: EntryErrors = !built.ok ? built.errors : {}
  const preview = form.amountType === 'FIXED' ? null : previewAmount(form.amountType, form.boxes)
  // a category of the other type cannot be used, and the app's own automatic ones are not for picking
  const choices = useMemo(() => (categories ?? []).filter((c) => c.type === form.type && !c.isSystem), [categories, form.type])

  // reads the amount, date and name off an invoice for the person to check
  async function scan(file: PickedFile) {
    if (!business) return
    setScanning(true)
    try {
      const found = await scanInvoice(business.id, form.accountId || accountId, file)
      setForm((f) => ({
        ...f,
        amountType: 'FIXED',
        boxes: [''],
        amountText: found.amount ? formatAmount(found.amount).replace(/,/g, '') : f.amountText,
        date: found.date && isIsoDay(found.date.slice(0, 10)) ? found.date.slice(0, 10) : f.date,
        counterparty: found.counterparty && !f.counterparty ? found.counterparty : f.counterparty,
      }))
      setScanNote(found.amount || found.date || found.counterparty ? t('entry.scanDone') : t('entry.scanNothing'))
    } catch (error) {
      setScanNote(describeError(error, t))
    } finally {
      setScanning(false)
    }
  }

  // attaches a file that came from the shared menu, once, a moment after the form opens
  const sharedUri = shared?.uri
  const sharedScan = sharedParams.scan === '1'
  const ready = Boolean(business && home)
  useEffect(() => {
    if (!shared || !ready) return
    let alive = true
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const file = await prepareShared(shared)
          if (!alive) return
          setReceipt(file)
          if (sharedScan) await scan(file)
        } catch {
          if (alive) setScanNote(t('entry.pickFailed'))
        }
      })()
    }, 0)
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // only when a different file was shared; the form's own state must not start it again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedUri, ready])

  if (!business || !home) return <Loading />
  if (!accountId) return <Screen><ErrorNote message={t('entry.noAccount')} /></Screen>

  const set = <K extends keyof EntryFormState>(key: K, value: EntryFormState[K]) => setForm((f) => ({ ...f, [key]: value }))
  const show = (key: keyof EntryErrors) => (submitted && errors[key] ? t(errors[key] as string) : null)
  // the date and the link are told straight away; the amount waits until a save was tried
  const showNow = (key: keyof EntryErrors) => (errors[key] ? t(errors[key] as string) : null)

  function changeAmountType(next: AmountType) {
    setForm((f) => ({ ...f, amountType: next, boxes: boxesFor(next, f.amountType === 'FIXED' ? [] : f.boxes) }))
  }

  async function pick(kind: 'camera' | 'photos' | 'pdf', thenScan: boolean) {
    setScanNote(null)
    let result: PickResult
    try {
      result = kind === 'camera' ? await takePhoto() : kind === 'photos' ? await chooseImage() : await choosePdf()
    } catch {
      setScanNote(t('entry.pickFailed'))
      return
    }
    if ('denied' in result) return setScanNote(t('entry.cameraDenied'))
    if ('cancelled' in result) return
    setReceipt(result.file)
    if (thenScan) await scan(result.file)
  }

  async function save() {
    setSubmitted(true)
    if (!built.ok || !business) return
    setSaving(true)
    setFailure(null)
    try {
      const { queued, result } =
        editing && initial
          ? await offline.submit({ kind: 'entry.update', businessId: business.id, id: initial.id, body: built.body })
          : await offline.submit({ kind: 'entry.create', businessId: business.id, body: built.body })
      let message = queued ? t('entry.queued') : editing ? t('entry.updated') : t('entry.saved')
      const savedId = editing ? initial?.id : (result as { id?: string } | undefined)?.id
      if (receipt && !queued && savedId) {
        try {
          await upload.mutateAsync({ entryId: savedId, file: receipt })
        } catch {
          message = t('entry.receiptFailed')
        }
      } else if (receipt && queued) {
        message = t('entry.queuedNoReceipt')
      }
      notify(message)
      if (onSaved) onSaved()
      else router.back()
    } catch (error) {
      setFailure(error)
    } finally {
      setSaving(false)
    }
  }

  const memoWithCalc = preview?.calculation ? appendCalculationToMemo(form.memo, preview.calculation) : null

  return (
    <Screen>
      <Row>
        <Chip label={t('cashbook.expense')} selected={form.type === 'EXPENSE'} onPress={() => setForm((f) => ({ ...f, type: 'EXPENSE', categoryId: undefined }))} />
        <Chip label={t('cashbook.income')} selected={form.type === 'INCOME'} onPress={() => setForm((f) => ({ ...f, type: 'INCOME', categoryId: undefined }))} />
      </Row>

      <Select<AmountType>
        label={t('entry.amountType')}
        value={form.amountType}
        options={AMOUNT_TYPES.map((value) => ({ value, label: t(`calc.type_${value}`) }))}
        onChange={changeAmountType}
      />

      {form.amountType === 'FIXED' ? (
        <TextField label={t('entry.amount')} value={form.amountText} onChangeText={(v) => set('amountText', v)} keyboardType="decimal-pad" autoFocus={!editing} error={show('amount')} placeholder="0.00" />
      ) : (
        <View style={{ gap: space.sm }}>
          {form.boxes.map((box, index) => {
            const name = boxKey(form.amountType, index)
            return (
              <TextField
                key={index}
                label={t(name.key, { n: name.n })}
                value={box}
                onChangeText={(v) => setForm((f) => ({ ...f, boxes: f.boxes.map((b, i) => (i === index ? v : b)) }))}
                keyboardType="numbers-and-punctuation"
              />
            )
          })}
          {isListType(form.amountType) ? (
            <Row>
              {form.boxes.length < MAX_LIST_BOXES ? <Button kind="ghost" label={t('entry.addNumber')} onPress={() => set('boxes', [...form.boxes, ''])} /> : null}
              {form.boxes.length > 2 ? <Button kind="ghost" label={t('entry.removeNumber')} onPress={() => set('boxes', form.boxes.slice(0, -1))} /> : null}
            </Row>
          ) : null}
          {preview?.amount !== null && preview?.amount !== undefined ? (
            <Note message={`${preview.calculation} = ${formatAmount(preview.amount)}`} />
          ) : preview && (submitted || !preview.incomplete) && preview.error ? (
            <Text variant="small" color={preview.incomplete ? undefined : p.rust} soft={preview.incomplete}>{t(`calc.${preview.error}`)}</Text>
          ) : null}
          {memoWithCalc && memoWithCalc !== form.memo.trim() ? <Button kind="ghost" label={t('entry.addCalcToDescription')} onPress={() => set('memo', memoWithCalc)} /> : null}
        </View>
      )}

      <View style={{ gap: space.xs }}>
        <Text variant="label" soft>{t('entry.category')} ({t('common.optional')})</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {choices.map((c) => (
            <Chip key={c.id} label={c.name} selected={form.categoryId === c.id} onPress={() => set('categoryId', form.categoryId === c.id ? undefined : c.id)} />
          ))}
          <Chip label={t('entry.manageCategories')} onPress={() => router.push('/categories')} />
        </Row>
      </View>

      {home.accounts.length > 1 ? (
        <Select label={t('entry.account')} value={form.accountId || accountId} options={home.accounts.map((a) => ({ value: a.id, label: a.name }))} onChange={(v) => set('accountId', v)} disabled={editing} />
      ) : null}

      <View style={{ gap: space.xs }}>
        <TextField label={t('entry.date')} value={form.date} onChangeText={(v) => set('date', v)} autoCapitalize="none" keyboardType="numbers-and-punctuation" error={showNow('date')} />
        <Row>
          <Chip label={t('entry.previousDay')} onPress={() => isIsoDay(form.date) && set('date', addDays(form.date, -1))} />
          <Chip label={t('common.today')} selected={form.date === todayIso()} onPress={() => set('date', todayIso())} />
          <Chip label={t('entry.nextDay')} onPress={() => isIsoDay(form.date) && set('date', addDays(form.date, 1))} />
        </Row>
        {isIsoDay(form.date) ? <Text variant="small" soft>{formatDay(form.date)}</Text> : null}
      </View>

      <TextField label={`${t('entry.description')} (${t('common.optional')})`} value={form.memo} onChangeText={(v) => set('memo', v)} placeholder={t('entry.descriptionHint')} maxLength={1000} error={show('memo')} />
      <TextField label={`${t('entry.counterparty')} (${t('common.optional')})`} value={form.counterparty} onChangeText={(v) => set('counterparty', v)} maxLength={200} error={show('counterparty')} />
      <TextField
        label={`${t('entry.proof')} (${t('common.optional')})`}
        value={form.proofUrl}
        onChangeText={(v) => set('proofUrl', v)}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://"
        error={showNow('proof')}
      />

      <View style={{ gap: space.xs }}>
        <Text variant="label" soft>{t('entry.receipt')} ({t('common.optional')})</Text>
        {initial?.receiptFileName && !receipt ? <Text variant="small" soft>{t('entry.receiptAttached')}: {initial.receiptFileName}</Text> : null}
        {receipt ? <Text variant="small">{receipt.name}</Text> : null}
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label={t('entry.takePhoto')} onPress={() => void pick('camera', false)} />
          <Chip label={t('entry.choosePhoto')} onPress={() => void pick('photos', false)} />
          <Chip label={t('entry.choosePdf')} onPress={() => void pick('pdf', false)} />
        </Row>
        {!editing ? (
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={scanning ? t('entry.scanning') : t('entry.scanPhoto')} onPress={() => !scanning && void pick('photos', true)} />
            <Chip label={t('entry.scanPdf')} onPress={() => !scanning && void pick('pdf', true)} />
          </Row>
        ) : null}
        {scanNote ? <Note message={scanNote} /> : null}
        {!offline.online ? <Note tone="warn" message={t('entry.receiptOnline')} /> : null}
      </View>

      {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
      <Button label={saving ? t('entry.saving') : editing ? t('entry.saveChanges') : t('entry.save')} loading={saving} onPress={() => void save()} />
      <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />
      {footer}
    </Screen>
  )
}


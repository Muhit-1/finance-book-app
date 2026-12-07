import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Image, View } from 'react-native'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, ErrorNote, Loading, Note, Row, Screen, SectionTitle, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useBusinessDetail, useDeleteBusiness, useSetPeriodLock, useUpdateBusiness } from '@/lib/api/settings'
import type { Business } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { buildBusinessUpdate, businessFormFrom, COMMON_COUNTRIES, CURRENCIES, type BusinessFormState } from '@/lib/business-form'
import { confirm } from '@/lib/confirm'
import { formatDay, isIsoDay } from '@/lib/format'
import { chooseLogo } from '@/lib/pick'
import { space } from '@/lib/theme'

// The owner's settings for a business: name, currency, address and bank details (these appear on invoices), the
// logo, the lock date and deleting the business.
export default function Settings() {
  const { business } = useBusiness()
  const { data, isLoading } = useBusinessDetail(business?.id)
  if (!business || isLoading || !data) return <Loading />
  return <SettingsForm key={data.id} business={data} />
}

function SettingsForm({ business }: { business: Business }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { notify } = useUndo()
  const { businesses, select } = useBusiness()
  const update = useUpdateBusiness(business.id)
  const lock = useSetPeriodLock(business.id)
  const remove = useDeleteBusiness()
  const [form, setForm] = useState<BusinessFormState>(() => businessFormFrom(business))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<unknown>(null)
  const [logoNote, setLogoNote] = useState<string | null>(null)
  const [lockDay, setLockDay] = useState(business.lockedBefore?.slice(0, 10) ?? '')
  const [lockProblem, setLockProblem] = useState<string | null>(null)
  const [confirmName, setConfirmName] = useState('')
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null)

  const set = <K extends keyof BusinessFormState>(key: K, value: BusinessFormState[K]) => setForm((f) => ({ ...f, [key]: value }))
  const err = (key: keyof BusinessFormState) => (errors[key] ? t(errors[key]) : null)

  async function save() {
    setFailure(null)
    const built = buildBusinessUpdate(form, business)
    if (!built.ok) return setErrors(built.errors as Record<string, string>)
    setErrors({})
    if (built.changed === 0) return notify(t('common.saved'))
    try {
      await update.mutateAsync(built.body)
      notify(t('common.saved'))
    } catch (e) {
      setFailure(e)
    }
  }

  async function pickLogo() {
    setLogoNote(null)
    try {
      const result = await chooseLogo()
      if ('cancelled' in result) return
      if ('tooBig' in result) return setLogoNote(t('settings.logoTooBig'))
      await update.mutateAsync({ logoUrl: result.dataUri })
      notify(t('common.saved'))
    } catch (e) {
      setLogoNote(describeError(e, t))
    }
  }

  async function removeLogo() {
    try {
      await update.mutateAsync({ logoUrl: null })
      notify(t('common.saved'))
    } catch (e) {
      setLogoNote(describeError(e, t))
    }
  }

  async function setLock(day: string | null) {
    setLockProblem(null)
    if (day !== null && !isIsoDay(day)) return setLockProblem(t('entry.dateInvalid'))
    try {
      await lock.mutateAsync(day)
      notify(day ? t('settings.locked', { day: formatDay(day) }) : t('settings.unlocked'))
      if (!day) setLockDay('')
    } catch (e) {
      setLockProblem(describeError(e, t))
    }
  }

  async function askDelete() {
    if (confirmName.trim() !== business.name) return setDeleteProblem(t('settings.typeName'))
    const yes = await confirm({ title: t('settings.deleteAsk', { name: business.name }), message: t('settings.deleteBody'), confirmLabel: t('settings.deleteConfirm'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await remove.mutateAsync(business.id)
      const next = businesses.find((b) => b.id !== business.id)
      if (next) select(next.id)
      router.replace('/')
    } catch (e) {
      setDeleteProblem(describeError(e, t))
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('settings.title') }} />
      <SectionTitle>{t('settings.general')}</SectionTitle>
      <TextField label={t('common.name')} value={form.name} onChangeText={(v) => set('name', v)} maxLength={120} error={err('name')} />
      <Text variant="label" soft>{t('business.currency')}</Text>
      <Row style={{ flexWrap: 'wrap' }}>
        {CURRENCIES.map((c) => (
          <Chip key={c} label={c} selected={form.currency === c} onPress={() => set('currency', c)} />
        ))}
      </Row>
      <Text variant="label" soft>{t('settings.country')}</Text>
      <Row style={{ flexWrap: 'wrap' }}>
        {COMMON_COUNTRIES.map((c) => (
          <Chip key={c} label={c} selected={form.country.toUpperCase() === c} onPress={() => set('country', form.country.toUpperCase() === c ? '' : c)} />
        ))}
      </Row>
      <TextField label={t('settings.countryCode')} value={form.country} onChangeText={(v) => set('country', v.toUpperCase())} maxLength={2} autoCapitalize="characters" error={err('country')} />

      <SectionTitle>{t('settings.onInvoices')}</SectionTitle>
      {business.logoUrl ? <Image accessibilityLabel={t('settings.logo')} source={{ uri: business.logoUrl }} resizeMode="contain" style={{ width: 160, height: 80 }} /> : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button kind="ghost" label={business.logoUrl ? t('settings.changeLogo') : t('settings.addLogo')} onPress={() => void pickLogo()} />
        {business.logoUrl ? <Button kind="ghost" label={t('settings.removeLogo')} onPress={() => void removeLogo()} /> : null}
      </Row>
      {logoNote ? <Note tone="warn" message={logoNote} /> : null}
      <TextField label={t('clients.address')} value={form.address} onChangeText={(v) => set('address', v)} maxLength={500} multiline error={err('address')} />
      <TextField label={t('clients.email')} value={form.contactEmail} onChangeText={(v) => set('contactEmail', v)} maxLength={254} keyboardType="email-address" autoCapitalize="none" error={err('contactEmail')} />
      <TextField label={t('settings.website')} value={form.website} onChangeText={(v) => set('website', v)} maxLength={255} keyboardType="url" autoCapitalize="none" error={err('website')} />
      <TextField label={t('invoices.terms')} value={form.defaultTerms} onChangeText={(v) => set('defaultTerms', v)} maxLength={5000} multiline error={err('defaultTerms')} />

      <SectionTitle>{t('settings.bank')}</SectionTitle>
      <Note message={t('settings.bankNote')} />
      <TextField label={t('settings.bankAccountName')} value={form.bankAccountName} onChangeText={(v) => set('bankAccountName', v)} maxLength={100} error={err('bankAccountName')} />
      <TextField label={t('settings.bankAccountNumber')} value={form.bankAccountNumber} onChangeText={(v) => set('bankAccountNumber', v)} maxLength={100} error={err('bankAccountNumber')} />
      <TextField label={t('settings.bankRouting')} value={form.bankRoutingNumber} onChangeText={(v) => set('bankRoutingNumber', v)} maxLength={100} error={err('bankRoutingNumber')} />
      <TextField label={t('settings.bankSwift')} value={form.bankSwiftCode} onChangeText={(v) => set('bankSwiftCode', v)} maxLength={100} autoCapitalize="characters" error={err('bankSwiftCode')} />
      <TextField label={t('settings.bankBranch')} value={form.bankBranch} onChangeText={(v) => set('bankBranch', v)} maxLength={100} error={err('bankBranch')} />

      {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
      <Button label={update.isPending ? t('entry.saving') : t('common.save')} loading={update.isPending} onPress={() => void save()} />

      <SectionTitle>{t('settings.closeBooks')}</SectionTitle>
      <Card>
        <Text soft>{business.lockedBefore ? t('settings.lockedNow', { day: formatDay(business.lockedBefore) }) : t('settings.notLocked')}</Text>
        <Text variant="small" soft>{t('settings.lockHint')}</Text>
        <TextField label={t('settings.lockBefore')} value={lockDay} onChangeText={setLockDay} placeholder="2026-10-01" keyboardType="numbers-and-punctuation" autoCapitalize="none" />
        {lockProblem ? <ErrorNote message={lockProblem} /> : null}
        <Row style={{ flexWrap: 'wrap' }}>
          <Button kind="ghost" label={t('settings.closeButton')} loading={lock.isPending} onPress={() => void setLock(lockDay.trim())} />
          {business.lockedBefore ? <Button kind="ghost" label={t('settings.openButton')} onPress={() => void setLock(null)} /> : null}
        </Row>
      </Card>

      <SectionTitle>{t('settings.danger')}</SectionTitle>
      <View style={{ gap: space.sm }}>
        <Text soft>{t('settings.deleteHint')}</Text>
        <TextField label={t('settings.typeNameLabel', { name: business.name })} value={confirmName} onChangeText={setConfirmName} />
        {deleteProblem ? <ErrorNote message={deleteProblem} /> : null}
        <Button kind="danger" label={t('settings.deleteBusiness')} loading={remove.isPending} onPress={() => void askDelete()} />
      </View>
    </Screen>
  )
}

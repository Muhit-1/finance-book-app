import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Select } from '@/components/Select'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, ErrorNote, Loading, Note, Row, Screen, SwitchRow, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { previewTypeChange, useTables, useUpdateField } from '@/lib/api/tables'
import type { FieldFormat, FieldType, TableField, TypeChangePreview } from '@/lib/api/types'
import { useBusiness } from '@/lib/BusinessContext'
import { cleanFormat, DATE_STYLES, formatParts, readFormat } from '@/lib/field-format'
import { space, usePalette } from '@/lib/theme'

// The types a person can change between (the same list as the web's column panel).
const TYPED: FieldType[] = ['TEXT', 'NUMBER', 'MONEY', 'DATE', 'CHOICE', 'TICK']
const DECIMALS = [0, 1, 2, 3, 4]

// How a column looks (decimals, commas, date style, alignment) and, for the plain types, a change of type that is
// checked first by the server. Nothing is stored here: the server keeps the format in the column's settings.
export default function ColumnLookScreen() {
  const { id, fieldId } = useLocalSearchParams<{ id: string; fieldId: string }>()
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: tables, isLoading } = useTables(business?.id)
  const table = tables?.find((x) => x.id === id)
  const field = table?.fields.find((f) => f.id === fieldId)
  if (isLoading || !table || !business) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: field ? field.name : t('columnlook.title') }} />
      {field ? <LookForm key={field.id} businessId={business.id} tableId={table.id} field={field} /> : <Note message={t('columnlook.gone')} />}
    </Screen>
  )
}

function LookForm({ businessId, tableId, field }: { businessId: string; tableId: string; field: TableField }) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { notify } = useUndo()
  const update = useUpdateField(businessId, tableId)
  const [format, setFormat] = useState<FieldFormat>(() => readFormat(field))
  const [failure, setFailure] = useState<unknown>(null)
  const parts = formatParts(field.type)
  const set = (patch: Partial<FieldFormat>) => setFormat((f) => ({ ...f, ...patch }))

  async function saveLook() {
    setFailure(null)
    try {
      // an empty format is sent as {} so an old one is cleared
      await update.mutateAsync({ id: field.id, config: { format: cleanFormat(format) } })
      notify(t('common.saved'))
      router.back()
    } catch (e) {
      setFailure(e)
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <Card>
        <Text variant="heading">{t('columnlook.look')}</Text>
        {parts.decimals ? (
          <View style={{ gap: space.xs }}>
            <Text variant="label">{t('columnlook.decimals')}</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip label={t('columnlook.usual')} selected={format.decimals === undefined} onPress={() => set({ decimals: undefined })} />
              {DECIMALS.map((d) => (
                <Chip key={d} label={String(d)} selected={format.decimals === d} onPress={() => set({ decimals: d })} />
              ))}
            </Row>
          </View>
        ) : null}
        {parts.thousands ? <SwitchRow label={t('columnlook.thousands')} value={format.thousands !== false} onValueChange={(on) => set({ thousands: on ? undefined : false })} /> : null}
        {parts.date ? (
          <View style={{ gap: space.xs }}>
            <Text variant="label">{t('columnlook.dateStyle')}</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip label={t('columnlook.usual')} selected={format.dateFormat === undefined} onPress={() => set({ dateFormat: undefined })} />
              {DATE_STYLES.map((s) => (
                <Chip key={s.value} label={s.label} selected={format.dateFormat === s.value} onPress={() => set({ dateFormat: s.value })} />
              ))}
            </Row>
          </View>
        ) : null}
        <View style={{ gap: space.xs }}>
          <Text variant="label">{t('columnlook.align')}</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={t('columnlook.usual')} selected={format.align === undefined} onPress={() => set({ align: undefined })} />
            <Chip label={t('columnlook.left')} selected={format.align === 'left'} onPress={() => set({ align: 'left' })} />
            <Chip label={t('columnlook.right')} selected={format.align === 'right'} onPress={() => set({ align: 'right' })} />
          </Row>
        </View>
        {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
        <Button label={update.isPending ? t('entry.saving') : t('common.save')} loading={update.isPending} onPress={() => void saveLook()} />
      </Card>

      {TYPED.includes(field.type) && !field.locked ? <TypeChange businessId={businessId} tableId={tableId} field={field} p={p} /> : null}
    </View>
  )
}

function TypeChange({ businessId, tableId, field, p }: { businessId: string; tableId: string; field: TableField; p: ReturnType<typeof usePalette> }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { notify } = useUndo()
  const update = useUpdateField(businessId, tableId)
  const [newType, setNewType] = useState<FieldType | ''>('')
  // the answer is kept with the type it belongs to, so an old answer is never shown for another type
  const [answer, setAnswer] = useState<{ type: FieldType; preview?: TypeChangePreview; error?: string } | null>(null)
  const [allowLoss, setAllowLoss] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  useEffect(() => {
    if (newType === '') return
    let stale = false
    previewTypeChange(businessId, tableId, field.id, { type: newType })
      .then((preview) => !stale && setAnswer({ type: newType, preview }))
      .catch((e) => !stale && setAnswer({ type: newType, error: describeError(e, t) }))
    return () => {
      stale = true
    }
  }, [newType, businessId, tableId, field.id, t])

  const shown = newType !== '' && answer && answer.type === newType ? answer : null
  const preview = shown?.preview

  async function change() {
    if (newType === '') return
    setFailure(null)
    try {
      await update.mutateAsync({ id: field.id, type: newType, allowLoss: allowLoss || undefined })
      notify(t('columnlook.changed', { type: t(`columns.type_${newType}`) }))
      router.back()
    } catch (e) {
      setFailure(e)
    }
  }

  return (
    <Card>
      <Text variant="heading">{t('columnlook.changeType')}</Text>
      <Select<string>
        label={t('columnlook.nowIs', { type: t(`columns.type_${field.type}`) })}
        value={newType}
        options={[{ value: '', label: t('columnlook.keep') }, ...TYPED.filter((x) => x !== field.type).map((x) => ({ value: x, label: t(`columns.type_${x}`) }))]}
        onChange={(v) => {
          setNewType(v as FieldType | '')
          setAllowLoss(false)
          setFailure(null)
        }}
      />
      {newType !== '' ? (
        <View style={{ gap: space.xs }} accessibilityLiveRegion="polite">
          {shown?.error ? (
            <Text color={p.rust}>{shown.error}</Text>
          ) : !preview ? (
            <Text soft>{t('columnlook.checking')}</Text>
          ) : (
            <>
              <Text>
                {preview.total === 0 ? t('columnlook.nothing') : t('columnlook.converts', { converts: preview.converts, total: preview.total })}
                {preview.empty > 0 && preview.total > 0 ? ` ${t('columnlook.empty', { count: preview.empty })}` : ''}
              </Text>
              {preview.options ? <Text variant="small" soft>{t('columnlook.found', { list: preview.options.join(', ') || t('columnlook.none') })}</Text> : null}
              {preview.lost > 0 ? (
                <>
                  <Text color={p.rust}>
                    {t('columnlook.lost', { count: preview.lost, examples: preview.samples.slice(0, 3).map((s) => `“${s.value}” (${t('columnlook.rowN', { n: s.rowNumber })}: ${s.reason})`).join('; ') })}
                  </Text>
                  <SwitchRow label={t('columnlook.anyway')} value={allowLoss} onValueChange={setAllowLoss} />
                </>
              ) : null}
              {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
              <Button
                label={t('columnlook.changeTo', { type: t(`columns.type_${newType}`) })}
                loading={update.isPending}
                disabled={update.isPending || (preview.lost > 0 && !allowLoss)}
                onPress={() => void change()}
              />
            </>
          )}
        </View>
      ) : null}
    </Card>
  )
}

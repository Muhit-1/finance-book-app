import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Sheet } from '@/components/Sheet'
import { useUndo } from '@/components/Undo'
import { Button, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { previewRule, useBulkUpdateRows } from '@/lib/api/tables'
import type { EngineRow, EngineTable } from '@/lib/api/types'
import { blockedKind, buildDateFix, pickDateSource } from '@/lib/blocked-fix'
import { formatMoney } from '@/lib/format'
import { radii, space, usePalette } from '@/lib/theme'

// The one line above a sheet that posts to the Cash book: what it adds up to right now. When some rows match but
// cannot post (no usable date, a formula error) it says so, and "Show them" lists them with a one-tap fix for the
// common case: copy another date column into the one the rule posts on. Same idea as the web's posting line.
export function PostingLine({ businessId, table, currency, rows, canEdit }: { businessId: string; table: EngineTable; currency: string; rows: EngineRow[]; canEdit: boolean }) {
  const { t } = useTranslation()
  const p = usePalette()
  const { notify } = useUndo()
  const queryClient = useQueryClient()
  const bulk = useBulkUpdateRows(businessId, table.id)
  const [open, setOpen] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const rule = table.rules.find((r) => r.enabled)
  const { data } = useQuery({
    queryKey: ['rule-preview', businessId, table.id, rule?.id, rule?.config],
    queryFn: () => previewRule(businessId, table.id, (rule as NonNullable<typeof rule>).config),
    enabled: Boolean(rule),
    staleTime: 5_000,
  })
  if (!rule || !data) return null
  const into = rule.config.direction === 'IN'
  const blocked = data.blockedRows ?? []
  const kind = blockedKind(blocked)
  const amount = formatMoney(Math.abs(data.total), currency)
  const dateField = table.fields.find((f) => f.id === rule.config.dateFieldId)
  const source = pickDateSource(table, rule.config)
  const fix = source && dateField ? buildDateFix(blocked, rows, dateField.id, source.id) : null

  async function applyFix() {
    if (!fix || fix.updates.length === 0) return
    setProblem(null)
    try {
      await bulk.mutateAsync(fix.updates)
      await queryClient.invalidateQueries({ queryKey: ['rule-preview', businessId, table.id] })
      setOpen(false)
      notify(t('postline.fixed', { count: fix.updates.length }))
    } catch (err) {
      setProblem(describeError(err, t))
    }
  }

  const message =
    data.blocked === 0
      ? t(into ? 'postline.addsIn' : 'postline.takesOut', { amount })
      : t(kind === 'error' ? 'postline.blockedError' : kind === 'both' ? 'postline.blockedBoth' : 'postline.blockedDate', { count: data.blocked, amount })

  return (
    <>
      <View
        accessibilityRole="summary"
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radii.control, backgroundColor: p.brassRow, borderWidth: 1, borderColor: p.line }}
      >
        <Text variant="small" color={p.brass} style={{ flex: 1 }}>
          {message}
        </Text>
        {data.blocked > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => setOpen(true)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text variant="label" color={p.brass} style={{ textDecorationLine: 'underline' }}>
              {t('postline.show')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Sheet visible={open} onClose={() => setOpen(false)} title={t('postline.title')}>
        <Text soft>{t(kind === 'error' ? 'postline.needAmount' : 'postline.needDate')}</Text>
        {blocked.slice(0, 8).map((b) => (
          <View key={b.rowId} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: space.xs }}>
            <Text variant="label" style={{ flex: 1 }}>
              {b.label}
            </Text>
            {b.amount !== null ? <Text variant="label">{formatMoney(b.amount, currency)}</Text> : null}
          </View>
        ))}
        {data.blocked > 8 ? <Text soft>{t('postline.andMore', { count: data.blocked - 8 })}</Text> : null}
        {fix && fix.missing > 0 && fix.updates.length > 0 ? <Text soft>{t('postline.fixMissing', { count: fix.missing, source: source?.name ?? '' })}</Text> : null}
        {problem ? <Text color={p.rust}>{problem}</Text> : null}
        {canEdit && fix && fix.updates.length > 0 && source && dateField ? (
          <Button label={t('postline.fix', { target: dateField.name, source: source.name })} onPress={() => void applyFix()} disabled={bulk.isPending} />
        ) : null}
      </Sheet>
    </>
  )
}

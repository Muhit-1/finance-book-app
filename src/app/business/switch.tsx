import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View } from 'react-native'
import { ActionSheet, type ActionEntry } from '@/components/ActionSheet'
import { CopyBusinessSheet } from '@/components/CopyBusinessSheet'
import { NewBusinessSheet } from '@/components/NewBusinessSheet'
import { SearchField } from '@/components/SearchField'
import { Chip, ErrorNote, Loading, Pill, Row, Screen, Text } from '@/components/ui'
import { useUndo } from '@/components/Undo'
import { describeError } from '@/lib/api/client'
import { useDeleteBusiness } from '@/lib/api/settings'
import { confirm } from '@/lib/confirm'
import { markOpened, useBusinessSummaries, useBusinessTemplates, type BusinessSummary } from '@/lib/api/summaries'
import { useBusiness } from '@/lib/BusinessContext'
import { formatDay, formatMoney } from '@/lib/format'
import { accessKind, filterSummaries, openTableId, previewBars, type HomeSort, type OwnerFilter } from '@/lib/home'
import { radii, space, usePalette } from '@/lib/theme'
import { Icon } from '@/components/Icon'

// The picture on a card: little bars that look like the sheet's rows, in the colours of its tables.
function Bars({ b }: { b: BusinessSummary }) {
  const p = usePalette()
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 72, backgroundColor: p.paper, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      {previewBars(b).map((bar, i) => (
        <View key={i} style={{ width: `${bar.width * 0.7}%`, height: 5, borderRadius: radii.check, backgroundColor: bar.color ?? p.stamp, opacity: i % 3 === 0 ? 0.6 : 0.32 }} />
      ))}
    </View>
  )
}

// Your businesses: search them, start a new one (blank or from a template), pick one to work in, make a copy.
export default function SwitchBusiness() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { business, select } = useBusiness()
  const { notify } = useUndo()
  const { data, error, isLoading, refetch } = useBusinessSummaries()
  const { data: templates } = useBusinessTemplates()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<HomeSort>('opened')
  const [owner, setOwner] = useState<OwnerFilter>('all')
  const [starting, setStarting] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<BusinessSummary | null>(null)
  const [copying, setCopying] = useState<BusinessSummary | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const remove = useDeleteBusiness()

  const list = useMemo(() => filterSummaries(data ?? [], owner, sort, q), [data, owner, sort, q])
  const hasShared = (data ?? []).some((b) => b.role !== 'OWNER')

  function open(b: BusinessSummary) {
    select(b.id)
    void markOpened(b.id, openTableId(b) ?? undefined)
    router.back()
  }

  const accessText = (b: BusinessSummary): string => {
    const kind = accessKind(b)
    if (kind === 'own') return ''
    if (kind === 'tables') return t('bizlist.sharedTables', { count: b.tables.length })
    return t(`bizlist.shared_${kind}`)
  }

  // Delete the whole business, as on the website: ask first, then remove it for good. The one you were in is left for
  // the next one in the list.
  async function askDelete(b: BusinessSummary) {
    const yes = await confirm({ title: t('settings.deleteAsk', { name: b.name }), message: t('settings.deleteBody'), confirmLabel: t('settings.deleteConfirm'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    setProblem(null)
    try {
      await remove.mutateAsync(b.id)
      if (b.id === business?.id) {
        const next = (data ?? []).find((x) => x.id !== b.id)
        if (next) select(next.id)
      }
      notify(t('bizlist.deleted', { name: b.name }))
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  const menu: ActionEntry[] = menuFor
    ? [
        { label: t('bizlist.open'), onPress: () => open(menuFor) },
        ...(menuFor.role === 'OWNER'
          ? ([
              { label: t('bizlist.copy'), onPress: () => setCopying(menuFor) },
              {
                label: t('bizlist.settings'),
                onPress: () => {
                  select(menuFor.id)
                  router.back()
                  router.push('/settings')
                },
              },
              'separator',
              { label: t('bizlist.delete'), danger: true, onPress: () => void askDelete(menuFor) },
            ] as ActionEntry[])
          : []),
      ]
    : []

  if (isLoading) return <Loading />
  return (
    <Screen top>
      <Text variant="title">{t('bizlist.title')}</Text>
      <SearchField label={t('bizlist.search')} value={q} onChangeText={setQ} />

      <Text variant="label" soft accessibilityRole="header">
        {t('bizlist.start')}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} style={{ flexGrow: 0 }}>
        {(templates ?? []).map((tpl) => (
          <Pressable
            key={tpl.key}
            accessibilityRole="button"
            accessibilityLabel={`${tpl.name}. ${tpl.tables.join(', ') || t('bizlist.blankBody')}`}
            onPress={() => setStarting(tpl.key)}
            style={{ width: 128, minHeight: 88, padding: space.md, borderRadius: radii.card, borderWidth: 1, borderColor: p.line, backgroundColor: p.card }}
          >
            <Text variant="label" color={tpl.key === 'blank' ? p.stamp : p.ink}>
              {tpl.key === 'blank' ? `+ ${tpl.name}` : tpl.name}
            </Text>
            <Text variant="small" soft numberOfLines={3}>
              {tpl.tables.join(', ') || t('bizlist.blankBody')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Row>
          <Chip label={t('bizlist.sortOpened')} selected={sort === 'opened'} onPress={() => setSort('opened')} />
          <Chip label={t('bizlist.sortName')} selected={sort === 'name'} onPress={() => setSort('name')} />
        </Row>
        {hasShared ? (
          <Row>
            <Chip label={t('bizlist.all')} selected={owner === 'all'} onPress={() => setOwner('all')} />
            <Chip label={t('bizlist.mine')} selected={owner === 'mine'} onPress={() => setOwner('mine')} />
            <Chip label={t('bizlist.shared')} selected={owner === 'shared'} onPress={() => setOwner('shared')} />
          </Row>
        ) : null}
      </Row>

      {problem ? <ErrorNote message={problem} /> : null}
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {list.length === 0 && data ? <Text soft>{t('bizlist.none')}</Text> : null}
      {list.map((b) => {
        const current = b.id === business?.id
        return (
          <View key={b.id} style={{ borderRadius: radii.card, borderWidth: current ? 2 : 1, borderColor: current ? p.stamp : p.line, backgroundColor: p.card, overflow: 'hidden' }}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: current }} accessibilityLabel={b.name} onPress={() => open(b)}>
              <Bars b={b} />
              <View style={{ padding: space.md, gap: space.xs }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>
                    {b.name}
                  </Text>
                  {b.balance !== null ? (
                    <Text variant="label" style={{ fontVariant: ['tabular-nums'] }} color={b.balance < 0 ? p.rust : p.ink}>
                      {formatMoney(b.balance, b.currency)}
                    </Text>
                  ) : (
                    <Pill label={t('bizlist.oneTable')} tone="warn" />
                  )}
                </Row>
                <Row style={{ flexWrap: 'wrap' }}>
                  <Pill label={b.currency} />
                  {accessText(b) ? <Text variant="small" soft>{accessText(b)}</Text> : null}
                  <Text variant="small" soft>
                    {b.lastOpenedAt ? t('bizlist.openedOn', { date: formatDay(b.lastOpenedAt.slice(0, 10)) }) : t('bizlist.neverOpened')}
                  </Text>
                </Row>
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('bizlist.more', { name: b.name })} onPress={() => setMenuFor(b)} hitSlop={8} style={{ position: 'absolute', right: 4, top: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.round, backgroundColor: p.card }}>
              <Icon name="dots" size="lg" />
            </Pressable>
          </View>
        )
      })}

      <ActionSheet visible={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor?.name} items={menu} />
      {starting !== null ? (
        <NewBusinessSheet
          visible
          startKey={starting}
          onClose={() => setStarting(null)}
          onCreated={(made) => {
            setStarting(null)
            select(made.id)
            void markOpened(made.id)
            router.back()
          }}
        />
      ) : null}
      {copying ? (
        <CopyBusinessSheet
          visible
          business={copying}
          onClose={() => setCopying(null)}
          onCopied={(made) => {
            setCopying(null)
            notify(t('bizlist.copied', { name: made.name }))
          }}
        />
      ) : null}
    </Screen>
  )
}

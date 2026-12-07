import { Redirect, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, useWindowDimensions, View } from 'react-native'
import { CombinedHome } from '@/components/CombinedHome'
import { Icon, type IconName } from '@/components/Icon'
import { EntryRow } from '@/components/EntryRow'
import { useUndo } from '@/components/Undo'
import { SearchEntry } from '@/components/SearchEntry'
import { StartChoice, WelcomeCards } from '@/components/StartPrompts'
import { NoticeBanner } from '@/components/NoticeBanner'
import { WaitingNote } from '@/components/WaitingNote'
import { Button, Card, Chip, EmptyState, ErrorNote, Loading, Money, Row, Screen, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useHome } from '@/lib/api/hooks'
import { useTables } from '@/lib/api/tables'
import { canEditBooks } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'
import { formatDay } from '@/lib/format'
import { homeShown } from '@/lib/perf'
import { isFreshBusiness } from '@/lib/start'
import { sizeClass } from '@/lib/layout'
import { MIN_TOUCH, radii, space, usePalette } from '@/lib/theme'

// one round action under the balance: an icon tile and its name
function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const p = usePalette()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: space.sm, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <View style={{ width: 52, height: 52, borderRadius: radii.card, backgroundColor: p.stampSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size="lg" color={p.stamp} />
      </View>
      <Text variant="small" style={{ textAlign: 'center' }} numberOfLines={1}>{label}</Text>
    </Pressable>
  )
}

export default function Home() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const wide = sizeClass(width) === 'wide'
  const { business, businesses, isLoading, select } = useBusiness()
  const [view, setView] = useState<'one' | 'all'>('one')
  const { hidden } = useUndo()
  const { data, error, refetch, isRefetching, isLoading: homeLoading } = useHome(business?.id)
  const { data: tables } = useTables(business?.id)

  // the first time the Home screen has its numbers is the end of the cold start (see the Speed screen)
  useEffect(() => {
    if (data) homeShown()
  }, [data])

  if (business?.access === 'table') return <Redirect href="/tables" />
  if (isLoading || (business && homeLoading && !data)) return <Loading />
  if (!business) {
    return (
      <Screen>
        <EmptyState title={t('home.noBusinessTitle')} body={t('home.noBusinessBody')} action={<Button label={t('business.create')} onPress={() => router.push('/business/switch')} />} />
      </Screen>
    )
  }

  // with more than one business of their own, the person can see them all together
  const several = businesses.filter((b) => b.access === 'owner').length > 1
  const switcher = several ? (
    <Row>
      <Chip label={business.name} selected={view === 'one'} onPress={() => setView('one')} />
      <Chip label={t('business.combined')} selected={view === 'all'} onPress={() => setView('all')} />
    </Row>
  ) : null
  if (view === 'all' && several) {
    return (
      <Screen>
        {switcher}
        <CombinedHome onOpen={(id) => { select(id); setView('one') }} />
      </Screen>
    )
  }

  const currency = business.currency
  const canAdd = canEditBooks(business.access)
  return (
    <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${business.name}. ${t('home.switch')}`}
        onPress={() => router.push('/business/switch')}
        style={{ minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.sm }}
      >
        <View style={{ flexShrink: 1 }}>
          <Text variant="title" numberOfLines={1}>{business.name}</Text>
          {data?.business.lockedBefore ? <Text variant="small" soft>{t('home.locked')} {formatDay(data.business.lockedBefore)}</Text> : null}
        </View>
        <Icon name="down" size="lg" color={p.inkSoft} />
      </Pressable>

      <SearchEntry />
      {switcher}
      <NoticeBanner />
      <WaitingNote />
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}

      {/* a business nobody has touched yet: three ways in, once */}
      {business.access === 'owner' && isFreshBusiness(tables) ? (
        <WelcomeCards
          businessId={business.id}
          onChoose={(choice: StartChoice) => {
            if (choice === 'upload') router.push('/import/sheet')
            else if (choice === 'templates') router.push({ pathname: '/tables', params: { start: 'templates' } })
            else router.push('/cashbook')
          }}
        />
      ) : null}

      {data ? (
        <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl } : { gap: space.md }}>
        <View style={[{ gap: space.md }, wide && { flex: 1.15 }]}>
          <Card>
            <Text variant="label" soft>{t('home.balance')}</Text>
            <Money value={data.balance.balance} currency={currency} variant="display" tone={data.balance.balance < 0 ? 'out' : 'plain'} />
            <Row style={{ justifyContent: 'space-between' }}>
              <View>
                <Text variant="small" soft>{t('home.moneyIn')}</Text>
                <Money value={data.balance.moneyIn} currency={currency} tone="in" />
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="small" soft>{t('home.moneyOut')}</Text>
                <Money value={data.balance.moneyOut} currency={currency} tone="out" />
              </View>
            </Row>
          </Card>

          <Row style={{ alignItems: 'flex-start' }}>
            {canAdd ? <QuickAction icon="plus" label={t('home.addEntry')} onPress={() => router.push('/entry/new')} /> : null}
            {canAdd ? <QuickAction icon="file" label={t('invoices.new')} onPress={() => router.push('/invoices/form')} /> : null}
            <QuickAction icon="table" label={t('tabs.tables')} onPress={() => router.push('/tables')} />
            {business.access === 'owner' ? <QuickAction icon="users" label={t('sharing.title')} onPress={() => router.push('/sharing')} /> : null}
          </Row>

          <Card>
            <Text variant="label" soft>{t('home.thisMonth')}</Text>
            <Row style={{ justifyContent: 'space-between' }}>
              <Money value={data.month.moneyIn} currency={currency} tone="in" />
              <Money value={data.month.moneyOut} currency={currency} tone="out" />
            </Row>
          </Card>

          <Card style={data.overdueInvoices.count > 0 ? { borderColor: p.rust } : undefined}>
            <Text variant="label" soft>{t('home.overdue')}</Text>
            {data.overdueInvoices.count > 0 ? (
              <Row style={{ justifyContent: 'space-between' }}>
                <Text>{data.overdueInvoices.count}</Text>
                <Money value={data.overdueInvoices.total} currency={currency} tone="out" />
              </Row>
            ) : (
              <Text soft>{t('home.nothingOverdue')}</Text>
            )}
          </Card>
        </View>

        <View style={[{ gap: space.md }, wide && { flex: 1 }]}>
          <Row style={{ justifyContent: 'space-between', marginTop: space.sm }}>
            <Text variant="heading">{t('home.recent')}</Text>
            <Text variant="label" color={p.stamp} onPress={() => router.push('/cashbook')} accessibilityRole="link">{t('common.seeAll')}</Text>
          </Row>
          {data.recent.filter((entry) => !hidden.has(entry.id)).length === 0 ? (
            <EmptyState title={t('home.noEntries')} action={canAdd ? <Button label={t('home.addEntry')} onPress={() => router.push('/entry/new')} /> : undefined} />
          ) : (
            data.recent
              .filter((entry) => !hidden.has(entry.id))
              .map((entry) => (
                <EntryRow key={entry.id} entry={entry} currency={currency} onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })} />
              ))
          )}
        </View>
        </View>
      ) : null}
    </Screen>
  )
}

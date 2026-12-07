import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { ActionSheet, type ActionEntry } from '@/components/ActionSheet'
import { SearchField } from '@/components/SearchField'
import { Sheet } from '@/components/Sheet'
import { StartStrip } from '@/components/StartPrompts'
import { Button, Chip, Money, Row, Text } from '@/components/ui'
import { canEditBooks, type Access } from '@/lib/access'
import type { CategoryType } from '@/lib/api/types'
import { isFreshBusiness } from '@/lib/start'
import { radii, space, usePalette } from '@/lib/theme'
import { IconButton } from '@/components/IconButton'

export interface CashbookFilterState {
  type: CategoryType | undefined
  accountId: string | undefined
}

// The top of the Cash book: one line (search, Filter, More), one line of numbers, and, only for a business nobody has
// touched, one line that offers to bring a sheet in. What used to be rows of chips lives in the Filter panel.
export function CashbookToolbar({
  businessId,
  access,
  currency,
  q,
  onSearch,
  filter,
  onFilter,
  accounts,
  totals,
  tables,
}: {
  businessId: string
  access: Access
  currency: string
  q: string
  onSearch: (text: string) => void
  filter: CashbookFilterState
  onFilter: (next: CashbookFilterState) => void
  accounts: { id: string; name: string }[]
  totals: { moneyIn: number; moneyOut: number; balance: number } | undefined
  tables: { kind: string; rowCount: number }[] | undefined
}) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const [showFilter, setShowFilter] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const active = (filter.type ? 1 : 0) + (filter.accountId ? 1 : 0)
  const edits = canEditBooks(access)
  const bookName = accounts.find((a) => a.id === filter.accountId)?.name

  const more = useMemo<ActionEntry[]>(
    () => [
      { label: t('cashbook.categories'), hint: t('cashbook.categoriesHint'), onPress: () => router.push('/categories') },
      ...(accounts.length > 0 ? [{ label: t('cashbook.manageBooks'), onPress: () => router.push('/accounts') }] : []),
      'separator' as const,
      ...(edits ? [{ label: t('cashbook.importFile'), hint: t('cashbook.importHint'), onPress: () => router.push('/import/cashbook') }] : []),
      { label: t('cashbook.exportData'), onPress: () => router.push('/export') },
    ],
    [t, router, accounts.length, edits],
  )

  return (
    <View style={{ gap: space.sm }}>
      <Row>
        <SearchField label={t('common.search')} placeholder={t('cashbook.searchPlaceholder')} value={q} onChangeText={onSearch} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active > 0 ? `${t('cashbook.filter')} (${active})` : t('cashbook.filter')}
          onPress={() => setShowFilter(true)}
          style={{ minHeight: 48, paddingHorizontal: space.md, borderRadius: radii.control, borderWidth: 1, borderColor: active > 0 ? p.stamp : p.line, backgroundColor: active > 0 ? p.stampSoft : p.card, justifyContent: 'center' }}
        >
          <Text variant="label" color={active > 0 ? p.stamp : p.ink}>
            {t('cashbook.filter')}
            {active > 0 ? ` · ${active}` : ''}
          </Text>
        </Pressable>
        <IconButton name="dots" label={t('cashbook.more')} onPress={() => setShowMore(true)} />
      </Row>

      {totals ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="small" soft>
            {t('cashbook.in')} <Money value={totals.moneyIn} currency={currency} tone="in" variant="small" />
          </Text>
          <Text variant="small" soft>
            {t('cashbook.out')} <Money value={totals.moneyOut} currency={currency} tone="out" variant="small" />
          </Text>
          <Text variant="small" soft>
            {t('cashbook.balance')} <Money value={totals.balance} currency={currency} variant="small" />
          </Text>
        </Row>
      ) : null}

      {active > 0 ? (
        <Row>
          <Text variant="small" soft style={{ flex: 1 }} numberOfLines={1}>
            {[filter.type ? t(filter.type === 'INCOME' ? 'cashbook.income' : 'cashbook.expense') : null, bookName].filter(Boolean).join(' · ')}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => onFilter({ type: undefined, accountId: undefined })}>
            <Text variant="small" color={p.stamp} style={{ textDecorationLine: 'underline' }}>
              {t('cashbook.clearFilters')}
            </Text>
          </Pressable>
        </Row>
      ) : null}

      {isFreshBusiness(tables) && edits ? (
        <StartStrip businessId={businessId} onUpload={() => router.push('/import/sheet')} onTemplates={() => router.push({ pathname: '/tables', params: { start: 'templates' } })} />
      ) : null}

      <ActionSheet visible={showMore} onClose={() => setShowMore(false)} items={more} title={t('cashbook.more')} />

      <Sheet visible={showFilter} onClose={() => setShowFilter(false)} title={t('cashbook.filter')}>
        <Text variant="label" soft>
          {t('cashbook.kind')}
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label={t('cashbook.all')} selected={!filter.type} onPress={() => onFilter({ ...filter, type: undefined })} />
          <Chip label={t('cashbook.income')} selected={filter.type === 'INCOME'} onPress={() => onFilter({ ...filter, type: 'INCOME' })} />
          <Chip label={t('cashbook.expense')} selected={filter.type === 'EXPENSE'} onPress={() => onFilter({ ...filter, type: 'EXPENSE' })} />
        </Row>
        {accounts.length > 1 ? (
          <>
            <Text variant="label" soft>
              {t('cashbook.book')}
            </Text>
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip label={t('cashbook.allBooks')} selected={!filter.accountId} onPress={() => onFilter({ ...filter, accountId: undefined })} />
              {accounts.map((a) => (
                <Chip key={a.id} label={a.name} selected={filter.accountId === a.id} onPress={() => onFilter({ ...filter, accountId: filter.accountId === a.id ? undefined : a.id })} />
              ))}
            </Row>
          </>
        ) : null}
        <Button label={t('common.done')} onPress={() => setShowFilter(false)} />
      </Sheet>
    </View>
  )
}

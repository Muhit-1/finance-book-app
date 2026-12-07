import { Stack, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { SearchField } from '@/components/SearchField'
import { Loading, Money, Screen, Text } from '@/components/ui'
import { useBusinessSearch } from '@/lib/api/search'
import { useBusiness } from '@/lib/BusinessContext'
import { buildHits, groupHits, type ActionKey, type SearchHit, type SearchTarget } from '@/lib/search'
import { radii, space, usePalette } from '@/lib/theme'
import { useDebounced } from '@/lib/useDebounced'

// Search the business in use: its tables, the rows in them, Cash book entries, invoices, and things to do.
// Only what the person may open comes back from the server.
export default function SearchScreen() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { business } = useBusiness()
  const [q, setQ] = useState('')
  const debounced = useDebounced(q)
  const ready = debounced.trim().length >= 2
  const { data, isFetching } = useBusinessSearch(business?.id, debounced)

  const names = useMemo<Record<ActionKey, string>>(
    () => ({
      invoices: t('searchpage.action_invoices'),
      connections: t('searchpage.action_connections'),
      statement: t('searchpage.action_statement'),
      monthly: t('searchpage.action_monthly'),
      newTable: t('searchpage.action_newTable'),
      uploadSheet: t('searchpage.action_uploadSheet'),
      share: t('searchpage.action_share'),
      lockPeriod: t('searchpage.action_lockPeriod'),
      settings: t('searchpage.action_settings'),
    }),
    [t],
  )
  const canManage = business?.access === 'owner'
  // the server's answer counts only for the words it was asked about (the screen types faster than the server answers)
  const fresh = ready && data !== undefined && data.q.trim().toLowerCase() === debounced.trim().toLowerCase() ? data : undefined
  const groups = useMemo(() => groupHits(buildHits(fresh, q, names, canManage)), [fresh, q, names, canManage])

  function open(target: SearchTarget) {
    switch (target.kind) {
      case 'cashbook':
        return router.push('/cashbook')
      case 'table':
        return router.push({ pathname: '/table/[id]', params: { id: target.id } })
      case 'row':
        return router.push({ pathname: '/table/[id]/row', params: { id: target.tableId, rowId: target.rowId } })
      case 'entry':
        return router.push({ pathname: '/entry/[id]', params: { id: target.id } })
      case 'invoice':
        return router.push({ pathname: '/invoices/[id]', params: { id: target.id } })
      case 'action':
        switch (target.action) {
          case 'invoices':
            return router.push('/invoices')
          case 'connections':
            return router.push('/connections')
          case 'statement':
            return router.push('/statement')
          case 'monthly':
            return router.push('/monthly')
          case 'newTable':
            return router.push({ pathname: '/tables', params: { start: 'templates' } })
          case 'uploadSheet':
            return router.push('/import/sheet')
          case 'share':
            return router.push('/sharing')
          default:
            return router.push('/settings')
        }
    }
  }

  function line(hit: SearchHit) {
    return (
      <Pressable
        key={hit.key}
        accessibilityRole="button"
        accessibilityLabel={[hit.label || t('searchpage.entry'), hit.sub, hit.tag].filter(Boolean).join('. ')}
        onPress={() => open(hit.target)}
        style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: p.line }}
      >
        {hit.color !== undefined ? <View style={{ width: 10, height: 10, borderRadius: radii.round, backgroundColor: hit.color ?? p.stamp }} accessibilityElementsHidden importantForAccessibility="no" /> : null}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1}>{hit.label || t('searchpage.entry')}</Text>
          {hit.sub || hit.tag ? (
            <Text variant="small" soft numberOfLines={1}>
              {[hit.tag, hit.sub].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        {hit.amount ? <Money value={hit.amount.direction === 'OUT' ? -hit.amount.value : hit.amount.value} currency={business?.currency ?? 'BDT'} tone={hit.amount.direction === 'OUT' ? 'out' : 'in'} /> : null}
      </Pressable>
    )
  }

  if (!business) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('searchpage.title') }} />
      <SearchField label={t('searchpage.field')} value={q} onChangeText={setQ} autoFocus />
      {!ready && q.trim().length > 0 ? <Text soft variant="small">{t('searchpage.type')}</Text> : null}
      {ready && isFetching && !fresh ? <Text soft variant="small">{t('searchpage.searching')}</Text> : null}
      {ready && fresh && groups.length === 0 ? <Text soft>{t('searchpage.none')}</Text> : null}
      {groups.map((g) => (
        <View key={g.group}>
          <Text variant="label" soft accessibilityRole="header" style={{ marginTop: space.sm }}>
            {t(`searchpage.group_${g.group}`)}
          </Text>
          {g.hits.map(line)}
        </View>
      ))}
    </Screen>
  )
}

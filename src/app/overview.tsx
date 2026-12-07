import { Stack } from 'expo-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, Loading, Money, Pill, Row, Screen, SectionTitle, Text } from '@/components/ui'
import { useCombined } from '@/lib/api/hooks'
import { useAccessGrantsAcross } from '@/lib/api/sharing'
import { useAuth } from '@/lib/auth/AuthContext'
import { useBusiness } from '@/lib/BusinessContext'
import { formatDay } from '@/lib/format'

// The account at a glance: who you are signed in as, every business you own, everyone who has access, and the
// balance of each currency (never added across currencies).
export default function Overview() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { businesses } = useBusiness()
  const owned = useMemo(() => businesses.filter((b) => b.access === 'owner'), [businesses])
  const { data: grants, isLoading: grantsLoading } = useAccessGrantsAcross(owned)
  const { data: combined } = useCombined()
  const active = grants.filter((g) => g.status === 'active')

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('overview.title') }} />
      <Card>
        <Text variant="label" soft>{t('overview.signedInAs')}</Text>
        <Text variant="heading">{user?.name}</Text>
        <Text soft>{user?.email}</Text>
      </Card>
      <Row>
        <Card style={{ flex: 1 }}>
          <Text variant="label" soft>{t('overview.owned')}</Text>
          <Text variant="title">{owned.length}</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Text variant="label" soft>{t('overview.activeGrants')}</Text>
          <Text variant="title">{active.length}</Text>
        </Card>
      </Row>
      <SectionTitle>{t('overview.balance')}</SectionTitle>
      {(combined?.byCurrency ?? []).map((c) => (
        <Card key={c.currency}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label">{c.currency}</Text>
            <Money value={c.balance} currency={c.currency} variant="heading" tone={c.balance < 0 ? 'out' : 'plain'} />
          </Row>
        </Card>
      ))}
      <SectionTitle>{t('overview.yourBusinesses')}</SectionTitle>
      {owned.map((b) => (
        <Card key={b.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{b.name}</Text>
            <Text soft>{b.currency}</Text>
          </Row>
        </Card>
      ))}
      <SectionTitle>{t('overview.everyone')}</SectionTitle>
      {grantsLoading ? <Loading /> : null}
      {!grantsLoading && active.length === 0 ? <Text soft>{t('overview.nobody')}</Text> : null}
      {active.map((g) => (
        <Card key={g.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{g.grantee.name || g.grantee.email}</Text>
            <Pill label={g.permission === 'EDIT' ? t('sharing.canChange') : t('sharing.canView')} tone="info" />
          </Row>
          <Text variant="small" soft>{g.businessName} · {g.grantee.email}</Text>
          <Text variant="small" soft>{t('sharing.until')} {formatDay(g.expiresAt)}</Text>
        </Card>
      ))}
    </Screen>
  )
}

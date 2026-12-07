import { Stack, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Button, Card, EmptyState, ErrorNote, Loading, Note, Pill, Screen, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useMyTickets } from '@/lib/api/support'
import { STATUS_LABEL, STATUS_TONE, ticketRef } from '@/lib/support'
import { radii, space, usePalette } from '@/lib/theme'
import { formatDay } from '@/lib/format'

// Help and support: the person's own requests. We answer here and send a notification to this phone.
export default function Support() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { data, error, isLoading, isRefetching, refetch } = useMyTickets()

  if (isLoading) return <Loading />
  return (
    <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
      <Stack.Screen options={{ headerShown: true, title: t('support.title') }} />
      <Note message={t('support.intro')} />
      <Button label={t('support.newRequest')} onPress={() => router.push('/support/new')} />
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data && data.length === 0 ? <EmptyState title={t('support.empty')} body={t('support.emptyBody')} /> : null}
      {(data ?? []).map((ticket) => (
        <Pressable
          key={ticket.id}
          accessibilityRole="button"
          accessibilityLabel={`${ticket.subject}, ${t(STATUS_LABEL[ticket.status])}${ticket.userUnread ? `, ${t('support.newAnswer')}` : ''}`}
          onPress={() => router.push({ pathname: '/support/[id]', params: { id: ticket.id } })}
        >
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              {ticket.userUnread ? <View accessibilityElementsHidden style={{ width: 10, height: 10, borderRadius: radii.round, backgroundColor: p.stamp }} /> : null}
              <Text variant="heading" style={{ flex: 1 }}>{ticket.subject}</Text>
            </View>
            <Text variant="small" soft>{ticketRef(ticket.number)} · {formatDay(ticket.lastMessageAt)}</Text>
            <Pill label={t(STATUS_LABEL[ticket.status])} tone={STATUS_TONE[ticket.status]} />
          </Card>
        </Pressable>
      ))}
      <Text variant="small" soft>{t('support.limits')}</Text>
    </Screen>
  )
}

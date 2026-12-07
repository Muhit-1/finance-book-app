import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useUndo } from '@/components/Undo'
import { Button, Card, EmptyState, ErrorNote, Loading, Note, Screen, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useEndSession, useSessions } from '@/lib/api/settings'
import { confirm } from '@/lib/confirm'
import { formatDay } from '@/lib/format'

// The phones and tablets signed in to this account. Ending one signs it out the next time it asks the server.
export default function Devices() {
  const { t } = useTranslation()
  const { notify } = useUndo()
  const { data, error, isLoading, refetch } = useSessions()
  const end = useEndSession()

  async function askEnd(id: string, name: string) {
    const yes = await confirm({ title: t('devices.endAsk', { name }), message: t('devices.endBody'), confirmLabel: t('devices.end'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await end.mutateAsync(id)
      notify(t('devices.ended'))
    } catch (e) {
      notify(describeError(e, t))
    }
  }

  if (isLoading) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('devices.title') }} />
      <Note message={t('devices.intro')} />
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data && data.length === 0 ? <EmptyState title={t('devices.empty')} /> : null}
      {(data ?? []).map((s) => {
        const name = s.deviceName || t('devices.unknown')
        return (
          <Card key={s.id}>
            <Text variant="heading">{name}</Text>
            <Text variant="small" soft>{s.platform ?? ''}</Text>
            <Text variant="small" soft>{t('devices.signedIn')} {formatDay(s.signedInAt)}</Text>
            {s.lastUsedAt ? <Text variant="small" soft>{t('devices.lastUsed')} {formatDay(s.lastUsedAt)}</Text> : null}
            <Button kind="ghost" label={t('devices.end')} onPress={() => void askEnd(s.id, name)} />
          </Card>
        )
      })}
    </Screen>
  )
}

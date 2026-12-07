import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useOffline } from '@/lib/offline/OfflineProvider'
import { space } from '@/lib/theme'
import { Button, Note, Row } from './ui'

// Shown on the main screens while something is waiting to be sent, failed, or there is no connection.
export function WaitingNote() {
  const { t } = useTranslation()
  const router = useRouter()
  const { waiting, failed, online, sending, flushNow } = useOffline()
  if (online && waiting === 0 && failed === 0) return null
  return (
    <View style={{ gap: space.sm }}>
      {!online ? <Note tone="warn" message={t('waiting.offline')} /> : null}
      {waiting > 0 ? (
        <>
          <Note tone="warn" message={t('waiting.count', { count: waiting })} />
          <Row>
            <Button kind="ghost" label={sending ? t('waiting.sending') : t('waiting.sendNow')} loading={sending} onPress={() => void flushNow()} />
            <Button kind="ghost" label={t('waiting.view')} onPress={() => router.push('/waiting')} />
          </Row>
        </>
      ) : null}
      {failed > 0 ? (
        <>
          <Note tone="warn" message={t('waiting.failedCount', { count: failed })} />
          <Button kind="ghost" label={t('waiting.view')} onPress={() => router.push('/waiting')} />
        </>
      ) : null}
    </View>
  )
}

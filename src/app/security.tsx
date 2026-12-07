import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, Note, Screen, SwitchRow, Text } from '@/components/ui'
import { useAppLock } from '@/lib/AppLockProvider'

// An extra lock on this phone: the phone's own fingerprint, face or PIN is asked for when the app opens.
export default function Security() {
  const { t } = useTranslation()
  const lock = useAppLock()
  const [refused, setRefused] = useState(false)

  async function change(on: boolean) {
    setRefused(false)
    const done = await lock.setEnabled(on)
    if (!done) setRefused(true)
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('security.title') }} />
      <Card>
        <SwitchRow label={t('security.lock')} hint={t('security.lockHint')} value={lock.enabled} onValueChange={(v) => void change(v)} disabled={!lock.available} />
        {!lock.available ? <Note tone="warn" message={t('security.unavailable')} /> : null}
        {refused ? <Note tone="warn" message={t('security.refused')} /> : null}
      </Card>
      <Text soft variant="small">{t('security.note')}</Text>
    </Screen>
  )
}

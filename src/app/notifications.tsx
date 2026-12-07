import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, ErrorNote, Note, Screen, SwitchRow, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useDevices, useUpdateDevice } from '@/lib/api/devices'
import { disablePush, enablePush, isPushOn, pushDeviceId } from '@/lib/push'

// Two kinds of notification, each on or off: an invoice that has gone overdue, and something shared with you.
export default function Notifications() {
  const { t } = useTranslation()
  const [on, setOn] = useState<boolean | null>(null)
  const [deviceId, setDeviceId] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const { data: devices } = useDevices(on === true)
  const update = useUpdateDevice()

  useEffect(() => {
    void Promise.all([isPushOn(), pushDeviceId()]).then(([isOn, id]) => {
      setOn(isOn)
      setDeviceId(id)
    })
  }, [])

  async function toggle(next: boolean) {
    setNote(null)
    setProblem(null)
    if (!next) {
      await disablePush()
      setOn(false)
      setDeviceId(null)
      return
    }
    const result = await enablePush({ ask: true })
    if (result.status === 'on') {
      setOn(true)
      setDeviceId(result.device.id)
    } else {
      setOn(false)
      setNote(t(`notifications.status_${result.status}`))
    }
  }

  async function change(patch: { notifyOverdue?: boolean; notifyShared?: boolean }) {
    if (!deviceId) return
    setProblem(null)
    try {
      await update.mutateAsync({ id: deviceId, ...patch })
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  const device = devices?.find((d) => d.id === deviceId)
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('notifications.title') }} />
      <Card>
        <SwitchRow label={t('notifications.on')} hint={t('notifications.onHint')} value={on === true} disabled={on === null} onValueChange={(v) => void toggle(v)} />
        {note ? <Note tone="warn" message={note} /> : null}
      </Card>
      {on && device ? (
        <Card>
          <SwitchRow label={t('notifications.overdue')} hint={t('notifications.overdueHint')} value={device.notifyOverdue} onValueChange={(v) => void change({ notifyOverdue: v })} />
          <SwitchRow label={t('notifications.shared')} hint={t('notifications.sharedHint')} value={device.notifyShared} onValueChange={(v) => void change({ notifyShared: v })} />
        </Card>
      ) : null}
      {problem ? <ErrorNote message={problem} /> : null}
      <Text soft variant="small">{t('notifications.privacy')}</Text>
    </Screen>
  )
}

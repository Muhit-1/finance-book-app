import { useNetInfo } from '@react-native-community/netinfo'
import { useQueryClient } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { useUndo } from '@/components/Undo'
import { Button, Card, Note, Screen, SwitchRow, Text } from '@/components/ui'
import { canSeeBooks } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { copyStore, decideCopy } from '@/lib/offline/copy-prefs'
import { netKind, runCopy } from '@/lib/offline/copy-runner'
import { sinceText } from '@/lib/offline/copy-text'
import { useOffline } from '@/lib/offline/OfflineProvider'

// How much of the business is on this phone, and the two choices about it. Reading works with no connection; what is
// added or changed offline waits in the queue and is sent later (see "Waiting to send").
export default function OfflineCopy() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { online } = useOffline()
  const net = useNetInfo()
  const state = useSyncExternalStore(copyStore.subscribe, copyStore.snapshot)
  const [loaded, setLoaded] = useState(false)
  // "updated 3 min ago" keeps counting while the screen is open
  const [now, setNow] = useState(() => Date.now())
  const id = business?.id
  const report = id ? state.reports[id] : undefined
  const books = business ? canSeeBooks(business.access) : false

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    void copyStore.load().then(async () => {
      if (id) await copyStore.report(id)
      setLoaded(true)
    })
  }, [id])

  const decision = decideCopy(state.prefs, { online, kind: netKind(net.type) })
  const running = state.phase === 'running'

  async function update() {
    if (!id) return
    const result = await runCopy(queryClient, {
      businessId: id,
      canSeeBooks: books,
      online,
      kind: netKind(net.type),
      force: true,
    })
    if (result === 'yes') notify(t('offline.updatedNow'))
  }

  async function remove() {
    if (!id) return
    const yes = await confirm({
      title: t('offline.removeAsk'),
      message: t('offline.removeAskBody'),
      confirmLabel: t('offline.remove'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    })
    if (!yes) return
    queryClient.removeQueries({
      predicate: (q) =>
        ['offline-entries', 'table-rows', 'table-summary', 'cashbook'].includes(String(q.queryKey[0])) &&
        q.queryKey[1] === id,
    })
    await copyStore.forget(id)
    notify(t('offline.removed'))
  }

  const status = running
    ? t('offline.running')
    : state.phase === 'failed'
      ? t('offline.failed')
      : decision === 'offline'
        ? t('offline.noConnection')
        : decision === 'waitWifi'
          ? t('offline.waitWifi')
          : decision === 'off'
            ? t('offline.switchedOff')
            : null

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('offline.title') }} />
      <Text soft>{t('offline.intro')}</Text>
      <Card>
        <SwitchRow
          label={t('offline.keep')}
          hint={t('offline.keepHint')}
          value={state.prefs.enabled}
          onValueChange={(v) => void copyStore.setPrefs({ enabled: v })}
        />
        <SwitchRow
          label={t('offline.wifiOnly')}
          hint={t('offline.wifiOnlyHint')}
          value={state.prefs.wifiOnly}
          disabled={!state.prefs.enabled}
          onValueChange={(v) => void copyStore.setPrefs({ wifiOnly: v })}
        />
      </Card>
      <Card>
        <Text variant="label" soft>
          {t('offline.onPhone')}
        </Text>
        {report ? (
          <>
            <Text>{t('offline.saved', { entries: report.entries, rows: report.rows, tables: report.tables })}</Text>
            <Text soft variant="small">
              {t('offline.updated', { when: sinceText(report.at, now, t) })}
            </Text>
          </>
        ) : (
          <Text soft>{loaded ? t('offline.never') : ''}</Text>
        )}
        {status ? (
          <Note tone={decision === 'yes' && !running && state.phase !== 'failed' ? 'info' : 'warn'} message={status} />
        ) : null}
        {report?.capped ? <Note message={t('offline.capped')} /> : null}
        {business && !books ? <Note message={t('offline.needsBooks')} /> : null}
      </Card>
      <Button label={t('offline.updateNow')} onPress={() => void update()} disabled={running || !online || !id} />
      <Button kind="ghost" label={t('offline.remove')} onPress={() => void remove()} disabled={!report} />
    </Screen>
  )
}

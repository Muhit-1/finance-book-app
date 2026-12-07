import { Stack, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Button, Card, EmptyState, Money, Pill, Row, Screen, Text } from '@/components/ui'
import { useBusiness } from '@/lib/BusinessContext'
import { formatDay } from '@/lib/format'
import { usePalette } from '@/lib/theme'
import { summarize } from '@/lib/offline/describe'
import { useOffline } from '@/lib/offline/OfflineProvider'

// What was saved on the phone while there was no connection, and what the server refused when it was sent.
export default function Waiting() {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const { business } = useBusiness()
  const { items, discard, retry, flushNow, sending, online } = useOffline()
  const currency = business?.currency ?? 'BDT'

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('waiting.title') }} />
      {items.length === 0 ? <EmptyState title={t('waiting.empty')} body={t('waiting.emptyBody')} /> : null}
      {items.map((item) => {
        const s = summarize(item)
        const failed = item.status === 'failed'
        const what = s.kind === 'entry.create' ? t('waiting.newEntry') : s.kind === 'entry.update' ? t('waiting.changedEntry') : s.kind === 'row.create' ? t('waiting.newRow') : t('waiting.changedRow')
        return (
          <Card key={item.id} style={failed ? { borderColor: p.rust } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="heading">{what}</Text>
              <Pill label={failed ? t('waiting.refused') : t('waiting.tag')} tone={failed ? 'bad' : 'warn'} />
            </Row>
            {s.amount !== undefined ? <Money value={s.type === 'INCOME' ? s.amount : -s.amount} currency={currency} tone={s.type === 'INCOME' ? 'in' : 'out'} /> : null}
            {s.memo ? <Text soft numberOfLines={2}>{s.memo}</Text> : null}
            {s.date ? <Text variant="small" soft>{formatDay(s.date)}</Text> : null}
            {failed ? <Text variant="small">{item.error === 'stale' ? t('waiting.stale') : item.error}</Text> : null}
            <Row>
              {failed ? <Button kind="ghost" label={t('waiting.tryAgain')} onPress={() => void retry(item.id)} /> : null}
              <Button kind="ghost" label={t('waiting.discard')} onPress={() => void discard(item.id)} />
            </Row>
          </Card>
        )
      })}
      {items.some((x) => x.status === 'waiting') ? <Button label={sending ? t('waiting.sending') : online ? t('waiting.sendNow') : t('waiting.offline')} loading={sending} disabled={!online} onPress={() => void flushNow()} /> : null}
      <Button kind="ghost" label={t('common.back')} onPress={() => router.back()} />
    </Screen>
  )
}

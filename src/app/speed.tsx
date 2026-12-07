import { Stack } from 'expo-router'
import * as Device from 'expo-device'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, ErrorNote, Row, Screen, Text } from '@/components/ui'
import { BENCH_ENTRIES, BENCH_ROWS, runBenchmarks } from '@/lib/bench'
import { shareText } from '@/lib/files'
import { cacheStorage } from '@/lib/offline/cache-storage'
import { measured, timingsText, type Timing } from '@/lib/perf'
import { usePalette } from '@/lib/theme'

const COUNTS: Record<string, number> = { parseSheet: BENCH_ROWS, renderCells: BENCH_ROWS, searchEntries: BENCH_ENTRIES }

function TimingRow({ timing, label }: { timing: Timing; label: string }) {
  const { t } = useTranslation()
  const p = usePalette()
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Text style={{ flex: 1 }}>{label}</Text>
      <Text
        variant="label"
        color={timing.ok ? p.stamp : p.rust}
        accessibilityLabel={`${timing.ms} ms, ${timing.ok ? t('speed.ok') : t('speed.slow')}`}
      >
        {timing.ms} ms {timing.ok ? '✓' : '✗'}
      </Text>
    </Row>
  )
}

// Times the app's heavy jobs on this phone, so the owner can see for real whether a low-end phone copes, and shows how
// long the real screens took to open while the app was used. Numbers stay on the phone unless they are shared by hand.
export default function Speed() {
  const { t } = useTranslation()
  const [results, setResults] = useState<Timing[]>([])
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run() {
    setFailed(false)
    setRunning(true)
    setResults([])
    try {
      // let the screen draw between jobs so the phone does not look frozen
      await runBenchmarks({
        storage: cacheStorage,
        tick: async (done) => {
          setResults((list) => [...list, done])
          await new Promise((resolve) => setTimeout(resolve, 30))
        },
      })
    } catch {
      setFailed(true)
    } finally {
      setRunning(false)
    }
  }

  const real = measured()
  const label = (id: string) => t(`speed.${id}`, { count: COUNTS[id] })
  const phone = [
    Device.modelName,
    Device.osName && `${Device.osName} ${Device.osVersion ?? ''}`.trim(),
    Device.totalMemory ? t('speed.memory', { gb: (Device.totalMemory / 1024 ** 3).toFixed(1) }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('speed.title') }} />
      <Text soft>{t('speed.intro')}</Text>
      <Card>
        <Text variant="label" soft>
          {t('speed.phone')}
        </Text>
        <Text>{phone || '—'}</Text>
      </Card>
      <Button
        label={running ? t('speed.running') : results.length > 0 ? t('speed.again') : t('speed.run')}
        onPress={() => void run()}
        loading={running}
      />
      {failed ? <ErrorNote message={t('speed.failed')} /> : null}
      {results.length > 0 ? (
        <Card>
          {results.map((r) => (
            <TimingRow key={r.id} timing={r} label={label(r.id)} />
          ))}
          <Text soft variant="small">
            {t('speed.budgetNote')}
          </Text>
        </Card>
      ) : null}
      <Card>
        <Text variant="label" soft>
          {t('speed.real')}
        </Text>
        {real.length === 0 ? (
          <Text soft>{t('speed.realNone')}</Text>
        ) : (
          real.map((r) => <TimingRow key={r.id} timing={r} label={label(r.id)} />)
        )}
      </Card>
      {results.length > 0 || real.length > 0 ? (
        <Button
          kind="ghost"
          label={t('speed.share')}
          onPress={() =>
            void shareText(
              [phone, timingsText('Check', results), timingsText('Screens', real)].join('\n\n'),
              'finance-books-speed.txt',
              'text/plain',
            )
          }
        />
      ) : null}
    </Screen>
  )
}

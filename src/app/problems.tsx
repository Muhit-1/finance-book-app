import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, EmptyState, Note, Row, Screen, Text } from '@/components/ui'
import { clearLog, logText, readLog, type LogEntry } from '@/lib/errorlog'
import { shareText } from '@/lib/files'

// What went wrong on this phone lately. Nothing here is sent anywhere unless you share it yourself.
export default function Problems() {
  const { t } = useTranslation()
  const [list, setList] = useState<LogEntry[] | null>(null)

  useEffect(() => {
    void readLog().then(setList)
  }, [])

  async function clear() {
    await clearLog()
    setList([])
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('problems.title') }} />
      <Note message={t('problems.intro')} />
      {list && list.length === 0 ? <EmptyState title={t('problems.empty')} /> : null}
      {(list ?? []).map((e, i) => (
        <Card key={`${e.at}-${i}`}>
          <Text variant="small" soft>{e.at.replace('T', ' ').slice(0, 19)} · {e.where}</Text>
          <Text>{e.message}</Text>
          {e.requestId ? <Text variant="small" soft>{t('problems.request')} {e.requestId}</Text> : null}
        </Card>
      ))}
      {list && list.length > 0 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          <Button kind="ghost" label={t('problems.share')} onPress={() => void shareText(logText(list), 'finance-books-problems.txt', 'text/plain')} />
          <Button kind="ghost" label={t('problems.clear')} onPress={() => void clear()} />
        </Row>
      ) : null}
    </Screen>
  )
}

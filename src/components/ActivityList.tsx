import { useTranslation } from 'react-i18next'
import { Button, Card, EmptyState, ErrorNote, Loading, Text } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useAudit, type AuditEvent } from '@/lib/api/trust'

/** "26 Oct 2026, 14:05" in the phone's own time */
export function whenText(iso: string): string {
  const d = new Date(iso)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

interface Change {
  field?: string
  from?: unknown
  to?: unknown
}

/** the "was, now" lines of a change to a row */
export function changeLines(event: Pick<AuditEvent, 'detail'>): string[] {
  const detail = event.detail as { changes?: Change[] } | null
  if (!detail || !Array.isArray(detail.changes)) return []
  const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))
  return detail.changes
    .filter((c) => c.field)
    .slice(0, 6)
    .map((c) => `${c.field}: ${show(c.from)} → ${show(c.to)}`)
}

// The newest changes first, thirty at a time. With a tableId it is that table's history, with a rowId that row's.
export function ActivityList({ businessId, tableId, rowId }: { businessId: string; tableId?: string; rowId?: string }) {
  const { t } = useTranslation()
  const { data, isLoading, error, hasNextPage, fetchNextPage, isFetchingNextPage, refetch } = useAudit(businessId, { tableId, rowId })
  const events = data?.pages.flatMap((p) => p.events) ?? []
  if (error && events.length === 0) return <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />
  if (isLoading) return <Loading />
  if (events.length === 0) return <EmptyState title={t('activity.empty')} />
  return (
    <>
      {events.map((event) => (
        <Card key={event.id}>
          <Text>{event.summary}</Text>
          {changeLines(event).map((line) => (
            <Text key={line} variant="small" soft>{line}</Text>
          ))}
          <Text variant="small" soft>{event.actor ?? t('activity.someone')} · {whenText(event.at)}</Text>
        </Card>
      ))}
      {hasNextPage ? <Button kind="ghost" label={isFetchingNextPage ? t('common.loading') : t('activity.older')} loading={isFetchingNextPage} onPress={() => void fetchNextPage()} /> : null}
    </>
  )
}

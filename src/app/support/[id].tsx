import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, EmptyState, ErrorNote, Loading, Note, Pill, Row, Screen, Text, TextField } from '@/components/ui'
import { ApiError, describeError } from '@/lib/api/client'
import { useCloseTicket, useMyTicket, useRateTicket, useReply } from '@/lib/api/support'
import { confirm } from '@/lib/confirm'
import { canRate, canReply, cleanText, MESSAGE_MAX, STATUS_LABEL, STATUS_TONE, ticketRef, whenText } from '@/lib/support'
import { radii, space, usePalette } from '@/lib/theme'

// One request: the messages (ours in a plain box, yours tinted), a reply box, close it, and five stars when it is done.
export default function SupportThread() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t } = useTranslation()
  const p = usePalette()
  const { notify } = useUndo()
  const { data: ticket, error, isLoading, refetch } = useMyTicket(id)
  const reply = useReply(id)
  const close = useCloseTicket(id)
  const rate = useRateTicket(id)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  if (isLoading) return <Loading />
  if (!ticket) {
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: true, title: t('support.title') }} />
        {error instanceof ApiError && error.status === 404 ? <EmptyState title={t('support.notFound')} /> : <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} />}
      </Screen>
    )
  }

  async function send() {
    const body = cleanText(text)
    if (!body) return
    setProblem(null)
    try {
      await reply.mutateAsync(body)
      setText('')
      notify(t('support.replySent'))
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function askClose() {
    const yes = await confirm({ title: t('support.closeAsk'), message: t('support.closeBody'), confirmLabel: t('support.close'), cancelLabel: t('common.cancel') })
    if (!yes) return
    try {
      await close.mutateAsync()
      notify(t('support.closedDone'))
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function stars(n: number) {
    try {
      await rate.mutateAsync(n)
      notify(t('support.thanks'))
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  const open = canReply(ticket.status)
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: ticketRef(ticket.number) }} />
      <View style={{ gap: space.xs }}>
        <Text variant="title">{ticket.subject}</Text>
        <Pill label={t(STATUS_LABEL[ticket.status])} tone={STATUS_TONE[ticket.status]} />
      </View>

      {ticket.messages
        .filter((m) => m.authorKind !== 'SYSTEM')
        .map((m) => {
          const mine = m.authorKind === 'USER'
          return (
            <View
              key={m.id}
              style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '92%', backgroundColor: mine ? p.stampSoft : p.card, borderColor: p.line, borderWidth: mine ? 0 : 1, borderRadius: radii.card, padding: space.md, gap: space.xs }}
            >
              <Text variant="small" soft style={{ fontWeight: '700' }}>{mine ? t('support.you') : `${t('support.supportName')} · ${m.authorName}`}</Text>
              <Text selectable>{m.body}</Text>
              <Text variant="small" soft>{whenText(m.createdAt)}</Text>
            </View>
          )
        })}

      {open ? (
        <Card>
          <TextField label={t('support.reply')} value={text} onChangeText={setText} maxLength={MESSAGE_MAX} multiline textAlignVertical="top" style={{ minHeight: 100, paddingTop: space.sm }} />
          {problem ? <ErrorNote message={problem} /> : null}
          <Row>
            <View style={{ flex: 1 }}>
              <Button kind="ghost" label={t('support.close')} onPress={() => void askClose()} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('support.replyButton')} disabled={!cleanText(text)} loading={reply.isPending} onPress={() => void send()} />
            </View>
          </Row>
        </Card>
      ) : (
        <Note message={t('support.closed')} />
      )}

      {canRate(ticket) ? (
        <Card>
          <Text variant="heading">{t('support.didWeHelp')}</Text>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip key={n} label={`${n} ★`} onPress={() => void stars(n)} />
            ))}
          </View>
        </Card>
      ) : null}
      {ticket.rating !== null ? <Text variant="small" soft>{t('support.rated', { stars: ticket.rating })}</Text> : null}
    </Screen>
  )
}

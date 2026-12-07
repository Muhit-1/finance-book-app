import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, ErrorNote, Note, Screen, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useCreateTicket } from '@/lib/api/support'
import { CATEGORIES, checkNewTicket, MESSAGE_MAX, SUBJECT_MAX, type TicketCategory } from '@/lib/support'
import { space } from '@/lib/theme'

// A new request: what it is about, a subject, a message, and an optional error id from an error message.
export default function NewRequest() {
  const { t } = useTranslation()
  const router = useRouter()
  const { notify } = useUndo()
  const create = useCreateTicket()
  const [category, setCategory] = useState<TicketCategory>('QUESTION')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [requestId, setRequestId] = useState('')
  const [checked, setChecked] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const result = checkNewTicket({ subject, message, requestId })
  const fieldError = (field: 'subject' | 'message' | 'requestId') => (checked && !result.ok && result.field === field ? t(result.message) : null)

  async function send() {
    setChecked(true)
    setProblem(null)
    if (!result.ok) return
    try {
      const ticket = await create.mutateAsync({ ...result.value, category })
      notify(t('support.sent'))
      router.replace({ pathname: '/support/[id]', params: { id: ticket.id } })
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('support.newRequest') }} />
      <Card>
        <Text variant="label" soft>{t('support.about')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {CATEGORIES.map((c) => (
            <Chip key={c.value} label={t(c.label)} selected={category === c.value} onPress={() => setCategory(c.value)} />
          ))}
        </View>
        <TextField label={t('support.subject')} value={subject} onChangeText={setSubject} maxLength={SUBJECT_MAX} placeholder={t('support.subjectHint')} error={fieldError('subject')} />
        <TextField
          label={t('support.message')}
          value={message}
          onChangeText={setMessage}
          maxLength={MESSAGE_MAX}
          multiline
          textAlignVertical="top"
          placeholder={t('support.messageHint')}
          error={fieldError('message')}
          style={{ minHeight: 140, paddingTop: space.sm }}
        />
        <TextField label={t('support.errorId')} value={requestId} onChangeText={setRequestId} maxLength={64} autoCapitalize="none" autoCorrect={false} error={fieldError('requestId')} />
        <Text variant="small" soft>{t('support.errorIdHint')}</Text>
      </Card>
      <Note message={t('support.automatic')} />
      {problem ? <ErrorNote message={problem} /> : null}
      <Button label={create.isPending ? t('support.sending') : t('support.send')} loading={create.isPending} onPress={() => void send()} />
    </Screen>
  )
}

import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sheet } from '@/components/Sheet'
import { Button, Card, EmptyState, ErrorNote, Loading, Row, Screen, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useClients, useCreateClient, useDeleteClient } from '@/lib/api/invoices'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// The people and companies invoices are made out to. A client with invoices cannot be deleted.
export default function Clients() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data, error, isLoading, refetch } = useClients(business?.id)
  const create = useCreateClient(business?.id)
  const remove = useDeleteClient(business?.id)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [email, setEmail] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  async function save() {
    if (!name.trim() || !address.trim()) return setProblem(t('clients.required'))
    if (email.trim() && !EMAIL.test(email.trim())) return setProblem(t('clients.emailInvalid'))
    setProblem(null)
    try {
      await create.mutateAsync({ name: name.trim(), address: address.trim(), ...(email.trim() ? { email: email.trim() } : {}) })
      setOpen(false)
      setName('')
      setAddress('')
      setEmail('')
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  async function askDelete(id: string, clientName: string) {
    const yes = await confirm({ title: t('clients.deleteAsk', { name: clientName }), message: t('clients.deleteBody'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await remove.mutateAsync(id)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  if (isLoading) return <Loading />
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('clients.title') }} />
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {!open && problem ? <ErrorNote message={problem} /> : null}
      {data && data.length === 0 ? <EmptyState title={t('clients.empty')} body={t('clients.emptyBody')} /> : null}
      {(data ?? []).map((c) => (
        <Card key={c.id}>
          <Text variant="heading">{c.name}</Text>
          <Text soft>{c.address}</Text>
          {c.email ? <Text variant="small" soft>{c.email}</Text> : null}
          <Row>
            <Button kind="ghost" label={t('common.delete')} onPress={() => void askDelete(c.id, c.name)} />
          </Row>
        </Card>
      ))}
      <Button label={t('clients.add')} onPress={() => { setProblem(null); setOpen(true) }} />

      <Sheet visible={open} onClose={() => setOpen(false)} title={t('clients.add')}>
        <TextField label={t('clients.name')} value={name} onChangeText={setName} maxLength={200} autoFocus />
        <TextField label={t('clients.address')} value={address} onChangeText={setAddress} maxLength={500} multiline />
        <TextField label={`${t('clients.email')} (${t('common.optional')})`} value={email} onChangeText={setEmail} maxLength={254} keyboardType="email-address" autoCapitalize="none" />
        {problem ? <ErrorNote message={problem} /> : null}
        <Button label={t('common.save')} loading={create.isPending} onPress={() => void save()} />
      </Sheet>
    </Screen>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { describeError } from '@/lib/api/client'
import { useCreateClient } from '@/lib/api/invoices'
import type { Client } from '@/lib/api/types'
import { Sheet } from './Sheet'
import { Button, ErrorNote, TextField } from './ui'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Add a client without leaving the screen that needs one (the invoice editor). The new client is handed back.
export function ClientSheet({ visible, onClose, businessId, onCreated }: { visible: boolean; onClose: () => void; businessId: string; onCreated: (client: Client) => void }) {
  const { t } = useTranslation()
  const create = useCreateClient(businessId)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [email, setEmail] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  async function save() {
    if (!name.trim() || !address.trim()) return setProblem(t('clients.required'))
    if (email.trim() && !EMAIL.test(email.trim())) return setProblem(t('clients.emailInvalid'))
    setProblem(null)
    try {
      const client = await create.mutateAsync({ name: name.trim(), address: address.trim(), ...(email.trim() ? { email: email.trim() } : {}) })
      setName('')
      setAddress('')
      setEmail('')
      onClose()
      onCreated(client)
    } catch (e) {
      setProblem(describeError(e, t))
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('clients.add')}>
      <TextField label={t('clients.name')} value={name} onChangeText={setName} maxLength={200} autoFocus />
      <TextField label={t('clients.address')} value={address} onChangeText={setAddress} maxLength={500} multiline />
      <TextField label={`${t('clients.email')} (${t('common.optional')})`} value={email} onChangeText={setEmail} maxLength={254} keyboardType="email-address" autoCapitalize="none" />
      {problem ? <ErrorNote message={problem} /> : null}
      <Button label={t('common.save')} loading={create.isPending} onPress={() => void save()} />
    </Sheet>
  )
}

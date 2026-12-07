import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, ErrorNote, Note, Screen, SectionTitle, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { deleteMyAccount, exportMyData } from '@/lib/api/settings'
import { useAuth } from '@/lib/auth/AuthContext'
import { confirm } from '@/lib/confirm'
import { shareText } from '@/lib/files'

// Your data: a copy of everything you own, and ending the account for good.
export default function Account() {
  const { t } = useTranslation()
  const { user, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null)

  async function exportAll() {
    setProblem(null)
    setBusy(true)
    try {
      const data = await exportMyData()
      await shareText(JSON.stringify(data, null, 2), `finance-books-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')
    } catch (e) {
      setProblem(describeError(e, t))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setDeleteProblem(null)
    if (typed.trim().toLowerCase() !== (user?.email ?? '').toLowerCase()) return setDeleteProblem(t('account.typeEmail'))
    const yes = await confirm({ title: t('account.deleteAsk'), message: t('account.deleteBody'), confirmLabel: t('account.deleteConfirm'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    setDeleting(true)
    try {
      await deleteMyAccount(typed.trim())
      await signOut()
    } catch (e) {
      setDeleteProblem(describeError(e, t))
      setDeleting(false)
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('account.title') }} />
      <SectionTitle>{t('account.export')}</SectionTitle>
      <Card>
        <Text soft>{t('account.exportBody')}</Text>
        {problem ? <ErrorNote message={problem} /> : null}
        <Button kind="ghost" label={busy ? t('invoices.preparing') : t('account.exportButton')} loading={busy} onPress={() => void exportAll()} />
      </Card>

      <SectionTitle>{t('account.delete')}</SectionTitle>
      <Card>
        <Note tone="warn" message={t('account.deleteWarning')} />
        <Text soft>{t('account.deleteHint')}</Text>
        <TextField label={t('account.typeEmailLabel', { email: user?.email ?? '' })} value={typed} onChangeText={setTyped} keyboardType="email-address" autoCapitalize="none" />
        {deleteProblem ? <ErrorNote message={deleteProblem} /> : null}
        <Button kind="danger" label={t('account.deleteButton')} loading={deleting} onPress={() => void remove()} />
      </Card>
    </Screen>
  )
}

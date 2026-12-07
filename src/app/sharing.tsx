import { Stack } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '@/components/Select'
import { Sheet } from '@/components/Sheet'
import { useUndo } from '@/components/Undo'
import { Button, Card, Chip, EmptyState, ErrorNote, Loading, Note, Pill, Row, Screen, Text, TextField } from '@/components/ui'
import { describeError } from '@/lib/api/client'
import { useAccessGrants, useCreateAccessGrant, useRevokeAccessGrant, useUpdateAccessGrant } from '@/lib/api/sharing'
import { useTables } from '@/lib/api/tables'
import type { AccessGrant, AccessPermission } from '@/lib/api/types'
import { isOwner } from '@/lib/access'
import { useBusiness } from '@/lib/BusinessContext'
import { confirm } from '@/lib/confirm'
import { formatDay } from '@/lib/format'
import { buildGrant, EXPIRY_CHOICES, expiresIn, type ShareDraft } from '@/lib/sharing'

const EMPTY: ShareDraft = { email: '', scope: 'BUSINESS', tableId: '', permission: 'VIEW', days: 30 }

// Who can see or change this business for a while: the whole business, or one table. The owner can end it any time.
export default function Sharing() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { notify } = useUndo()
  const { data, error, isLoading, refetch } = useAccessGrants(business && isOwner(business.access) ? business.id : undefined)
  const { data: tables } = useTables(business?.id)
  const create = useCreateAccessGrant(business?.id)
  const revoke = useRevokeAccessGrant(business?.id)
  const updateGrant = useUpdateAccessGrant(business?.id)
  // the share being changed in place: its new permission and, optionally, a new end date
  const [editing, setEditing] = useState<AccessGrant | null>(null)
  const [editPermission, setEditPermission] = useState<AccessPermission>('VIEW')
  const [editDays, setEditDays] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<ShareDraft>(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  if (!business || !isOwner(business.access)) return <Screen><Note message={t('sharing.ownerOnly')} /></Screen>
  if (isLoading) return <Loading />

  const built = buildGrant(draft)
  const errors = !built.ok ? built.errors : {}
  const mine = (tables ?? []).filter((x) => x.kind === 'TABLE')

  async function share() {
    setSubmitted(true)
    setFailure(null)
    if (!built.ok) return
    try {
      await create.mutateAsync(built.body)
      notify(t('sharing.shared'))
      setOpen(false)
      setDraft(EMPTY)
      setSubmitted(false)
    } catch (e) {
      setFailure(e)
    }
  }

  async function askRevoke(id: string, who: string) {
    const yes = await confirm({ title: t('sharing.revokeAsk', { name: who }), message: t('sharing.revokeBody'), confirmLabel: t('sharing.revoke'), cancelLabel: t('common.cancel'), destructive: true })
    if (!yes) return
    try {
      await revoke.mutateAsync(id)
      notify(t('sharing.revoked'))
    } catch (e) {
      notify(describeError(e, t))
    }
  }

  function startEdit(g: AccessGrant) {
    setFailure(null)
    setEditPermission(g.permission)
    setEditDays(null)
    setEditing(g)
  }
  async function saveEdit() {
    if (!editing) return
    setFailure(null)
    try {
      await updateGrant.mutateAsync({
        id: editing.id,
        ...(editPermission !== editing.permission ? { permission: editPermission } : {}),
        ...(editDays !== null ? { expiresAt: expiresIn(editDays) } : {}),
      })
      notify(t('shareedit.done'))
      setEditing(null)
    } catch (e) {
      setFailure(e)
    }
  }

  const permissionLabel = (p: AccessPermission) => (p === 'EDIT' ? t('sharing.canChange') : t('sharing.canView'))
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('sharing.title') }} />
      <Text soft>{t('sharing.intro')}</Text>
      {error && !data ? <ErrorNote message={describeError(error, t)} onRetry={() => void refetch()} /> : null}
      {data && data.length === 0 ? <EmptyState title={t('sharing.empty')} /> : null}
      {(data ?? []).map((g) => (
        <Card key={g.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{g.grantee.name || g.grantee.email}</Text>
            <Pill label={t(`sharing.status_${g.status}`)} tone={g.status === 'active' ? 'good' : 'plain'} />
          </Row>
          <Text variant="small" soft>{g.grantee.email}</Text>
          <Text>{g.scope === 'TABLE' ? t('sharing.oneTable', { name: g.tableName ?? '' }) : t('sharing.wholeBusiness')} · {permissionLabel(g.permission)}</Text>
          <Text variant="small" soft>{t('sharing.until')} {formatDay(g.expiresAt)}</Text>
          {g.status === 'active' ? (
            <Row>
              <Button kind="ghost" label={t('shareedit.change')} onPress={() => startEdit(g)} />
              <Button kind="ghost" label={t('sharing.revoke')} onPress={() => void askRevoke(g.id, g.grantee.name || g.grantee.email)} />
            </Row>
          ) : null}
        </Card>
      ))}
      <Button label={t('sharing.add')} onPress={() => { setSubmitted(false); setFailure(null); setOpen(true) }} />

      <Sheet visible={editing !== null} onClose={() => setEditing(null)} title={editing ? t('shareedit.title', { name: editing.grantee.name || editing.grantee.email }) : ''}>
        <Row>
          <Chip label={t('sharing.canView')} selected={editPermission === 'VIEW'} onPress={() => setEditPermission('VIEW')} />
          <Chip label={t('sharing.canChange')} selected={editPermission === 'EDIT'} onPress={() => setEditPermission('EDIT')} />
        </Row>
        <Text variant="label" soft>{t('shareedit.newDate')}</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label={editing ? t('shareedit.keepDate', { date: formatDay(editing.expiresAt) }) : ''} selected={editDays === null} onPress={() => setEditDays(null)} />
          {EXPIRY_CHOICES.map((days) => (
            <Chip key={days} label={t('sharing.days', { count: days })} selected={editDays === days} onPress={() => setEditDays(days)} />
          ))}
        </Row>
        {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
        <Button label={t('shareedit.save')} loading={updateGrant.isPending} onPress={() => void saveEdit()} />
      </Sheet>

      <Sheet visible={open} onClose={() => setOpen(false)} title={t('sharing.add')}>
        <TextField label={t('sharing.email')} value={draft.email} onChangeText={(v) => setDraft((d) => ({ ...d, email: v }))} keyboardType="email-address" autoCapitalize="none" error={submitted && errors.email ? t(errors.email) : null} />
        <Row>
          <Chip label={t('sharing.wholeBusiness')} selected={draft.scope === 'BUSINESS'} onPress={() => setDraft((d) => ({ ...d, scope: 'BUSINESS' }))} />
          <Chip label={t('sharing.chooseTable')} selected={draft.scope === 'TABLE'} onPress={() => setDraft((d) => ({ ...d, scope: 'TABLE' }))} />
        </Row>
        {draft.scope === 'TABLE' ? (
          <Select<string> label={t('sharing.table')} value={draft.tableId} options={mine.map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => setDraft((d) => ({ ...d, tableId: v }))} placeholder={t('columns.chooseTable')} error={submitted && errors.table ? t(errors.table) : null} />
        ) : null}
        <Row>
          <Chip label={t('sharing.canView')} selected={draft.permission === 'VIEW'} onPress={() => setDraft((d) => ({ ...d, permission: 'VIEW' }))} />
          <Chip label={t('sharing.canChange')} selected={draft.permission === 'EDIT'} onPress={() => setDraft((d) => ({ ...d, permission: 'EDIT' }))} />
        </Row>
        <Text variant="label" soft>{t('sharing.for')}</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {EXPIRY_CHOICES.map((days) => (
            <Chip key={days} label={t('sharing.days', { count: days })} selected={draft.days === days} onPress={() => setDraft((d) => ({ ...d, days }))} />
          ))}
        </Row>
        {failure ? <ErrorNote message={describeError(failure, t)} /> : null}
        <Button label={t('sharing.shareButton')} loading={create.isPending} onPress={() => void share()} />
      </Sheet>
    </Screen>
  )
}

import { useTranslation } from 'react-i18next'
import { Alert, Platform } from 'react-native'
import { Button, Card, LinkRow, Screen, Text } from '@/components/ui'
import { WaitingNote } from '@/components/WaitingNote'
import { canEditBooks, canSeeBooks, isOwner } from '@/lib/access'
import { useAuth } from '@/lib/auth/AuthContext'
import { useBusiness } from '@/lib/BusinessContext'
import { APP_VERSION } from '@/lib/config'
import { useSupportUnread } from '@/lib/api/support'
import { useOffline } from '@/lib/offline/OfflineProvider'

export default function More() {
  const { t } = useTranslation()
  const { user, signOut } = useAuth()
  const { business } = useBusiness()
  const { waiting, failed } = useOffline()
  const unread = useSupportUnread().data?.count ?? 0
  const access = business?.access
  const books = access ? canSeeBooks(access) : false
  const owner = access ? isOwner(access) : false
  const edits = access ? canEditBooks(access) : false

  function confirmSignOut() {
    if (Platform.OS === 'web') return void signOut()
    Alert.alert(t('more.signOutConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('more.signOut'), style: 'destructive', onPress: () => void signOut() },
    ])
  }

  return (
    <Screen>
      <Text variant="title">{t('more.title')}</Text>
      <WaitingNote />

      <Card>
        <Text variant="label" soft>{t('more.account')}</Text>
        <Text>{user?.name}</Text>
        <Text soft variant="small">{user?.email}</Text>
      </Card>

      <Card>
        <Text variant="label" soft>{t('more.business')}</Text>
        <LinkRow label={business?.name ?? t('home.noBusinessTitle')} hint={t('more.switchBusiness')} icon="building" href="/business/switch" />
        {owner ? <LinkRow label={t('settings.title')} icon="edit" href="/settings" /> : null}
        {books ? <LinkRow label={t('accounts.title')} icon="wallet" href="/accounts" /> : null}
        {books ? <LinkRow label={t('categories.title')} icon="table" href="/categories" /> : null}
        {edits ? <LinkRow label={t('clients.title')} icon="users" href="/clients" /> : null}
        {owner ? <LinkRow label={t('sharing.title')} icon="users" href="/sharing" /> : null}
        {books ? <LinkRow label={t('activity.title')} icon="recent" href="/activity" /> : null}
        {edits ? <LinkRow label={t('trash.title')} icon="trash" href="/trash" /> : null}
        {books ? <LinkRow label={t('connections.title')} icon="link" href="/connections" /> : null}
        {owner ? <LinkRow label={t('overview.title')} icon="lock" href="/overview" /> : null}
      </Card>

      {books ? (
        <Card>
          <Text variant="label" soft>{t('more.data')}</Text>
          {edits ? <LinkRow label={t('import.title')} hint={t('import.menuHint')} icon="upload" href="/import/cashbook" /> : null}
          {owner ? <LinkRow label={t('import.sheetTitle')} hint={t('import.sheetMenuHint')} icon="upload" href="/import/sheet" /> : null}
          <LinkRow label={t('export.title')} icon="download" href="/export" />
        </Card>
      ) : null}

      {books ? (
        <Card>
          <Text variant="label" soft>{t('reports.title')}</Text>
          <LinkRow label={t('reports.statement')} icon="file" href="/statement" />
          <LinkRow label={t('reports.monthly')} icon="calendar" href="/monthly" />
          <LinkRow label={t('reports.title')} hint={t('reports.hint')} icon="trend" href="/reports" />
        </Card>
      ) : null}

      <Card>
        <Text variant="label" soft>{t('more.thisPhone')}</Text>
        <LinkRow label={t('waiting.title')} hint={waiting + failed > 0 ? t('waiting.count', { count: waiting + failed }) : undefined} icon="recent" href="/waiting" />
        <LinkRow label={t('offline.title')} icon="download" href="/offline" />
        <LinkRow label={t('notifications.title')} icon="bell" href="/notifications" />
        <LinkRow label={t('appearance.title')} icon="palette" href="/appearance" />
        <LinkRow label={t('security.title')} icon="lock" href="/security" />
        <LinkRow label={t('devices.title')} icon="phone" href="/devices" />
        <LinkRow label={t('account.title')} icon="users" href="/account" />
        <LinkRow label={t('support.title')} hint={unread > 0 ? t('support.newAnswer') : undefined} icon="help" href="/support" />
        <LinkRow label={t('problems.title')} icon="shield" href="/problems" />
        <LinkRow label={t('speed.title')} icon="trend" href="/speed" />
      </Card>

      <Text soft variant="small">{t('more.version')} {APP_VERSION}</Text>
      <Button kind="ghost" label={t('more.signOut')} onPress={confirmSignOut} />
    </Screen>
  )
}

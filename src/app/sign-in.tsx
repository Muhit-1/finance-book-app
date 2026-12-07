import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Icon, type IconName } from '@/components/Icon'
import { Button, Card, ErrorNote, Screen, Text, TextField } from '@/components/ui'
import { ApiError, describeError } from '@/lib/api/client'
import { useNotice } from '@/lib/api/support'
import { useAuth } from '@/lib/auth/AuthContext'
import { takeEndedBecause } from '@/lib/auth/session'
import { radii, space, usePalette } from '@/lib/theme'
import { LogoMark } from '@/lib/theme/LogoMark'

const POINTS: { icon: IconName; key: 'point1' | 'point2' | 'point3' }[] = [
  { icon: 'wallet', key: 'point1' },
  { icon: 'file', key: 'point2' },
  { icon: 'users', key: 'point3' },
]

// The first page: who we are, what the app does, and one card to sign in or create an account with an email address.
export default function SignIn() {
  const { t } = useTranslation()
  const p = usePalette()
  const { signIn, register } = useAuth()
  // the support address (set in the admin panel) for someone whose account is deactivated; none is needed to sign in
  const { data: notice } = useNotice()
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // a person signed out because their account was deactivated is told why (once)
  const [endedBecause] = useState(() => takeEndedBecause())
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // the same limits as the API, so the button only wakes up for something it can accept
  const ready = email.trim() !== '' && password !== '' && (!creating || (name.trim() !== '' && password.length >= 8))
  const deactivated = notice?.supportEmail ? t('errors.account_disabled', { email: notice.supportEmail }) : t('errors.account_disabled_plain')

  async function submit() {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      if (creating) await register(name.trim(), email.trim(), password)
      else await signIn(email.trim(), password)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'account_disabled') setError(deactivated)
      else if (e instanceof ApiError && e.code === 'signup_closed') setError(t('errors.signup_closed'))
      // a wrong password or a locked account: the server's sentence says it, "please sign in again" would not
      else if (e instanceof ApiError && (e.status === 401 || e.status === 429)) setError(e.message)
      else setError(describeError(e, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen top>
      <View style={{ paddingTop: space.xl, paddingBottom: space.lg, gap: space.lg }}>
        <LogoMark size={72} />
        <View style={{ gap: space.xs }}>
          <Text variant="title">{t('common.appName')}</Text>
          <Text soft>{t('signinx.tagline')}</Text>
        </View>
      </View>

      <View style={{ gap: space.md, paddingBottom: space.lg }}>
        {POINTS.map((point) => (
          <View key={point.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ width: 40, height: 40, borderRadius: radii.control, backgroundColor: p.stampSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={point.icon} size="md" color={p.stamp} />
            </View>
            <Text style={{ flex: 1 }}>{t(`signinx.${point.key}`)}</Text>
          </View>
        ))}
      </View>

      <Card style={{ gap: space.md }}>
        {creating ? <TextField label={t('signIn.name')} value={name} onChangeText={setName} autoComplete="name" maxLength={120} /> : null}
        <TextField label={t('signIn.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" maxLength={254} />
        <TextField
          label={t(creating ? 'signIn.passwordNew' : 'signIn.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={creating ? 'new-password' : 'current-password'}
          maxLength={72}
          onSubmitEditing={() => void submit()}
        />
        <Button label={t(creating ? 'signIn.createAccount' : 'signIn.signIn')} loading={busy} disabled={!ready} onPress={() => void submit()} />
        <Button
          kind="ghost"
          label={t(creating ? 'signIn.toSignIn' : 'signIn.toRegister')}
          disabled={busy}
          onPress={() => {
            setCreating(!creating)
            setError(null)
          }}
        />
      </Card>

      {endedBecause === 'account_disabled' && !error ? <ErrorNote message={deactivated} /> : null}
      {error ? <ErrorNote message={error} /> : null}
    </Screen>
  )
}

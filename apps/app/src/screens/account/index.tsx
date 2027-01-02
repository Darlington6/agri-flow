import { router } from 'expo-router'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Linking, StyleSheet, View } from 'react-native'

import { ApiError, OfflineError, useAuth } from '@/auth'
import * as api from '@/auth/api'
import type { Language } from '@/auth/types'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { ChipGroup } from '@/components/chip-group'
import { ChoiceField } from '@/components/choice-field'
import { Message } from '@/components/message'
import { PhoneField, usePhoneField } from '@/components/phone-field'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { LANGUAGES, useI18n, type Translate } from '@/i18n'
import { countryOptions, flag, formatPhone } from '@/lib/phone'
import { useIsTabRoot } from '@/navigation/use-tabs'
import { ROLE_ORDER, whoCanReachYouKey, type Profile, type SelfServeRole, type SetupOptions } from '@/onboarding'
import { radius, space, usePalette, useThemePreference, type ThemeChoice } from '@/theme'
import { RoleDetailsForm } from '@/screens/welcome/role-details'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE = /^\d{6}$/

function messageFor(error: unknown, t: Translate): string {
  if (error instanceof OfflineError) return t('common.offline')
  if (error instanceof ApiError) return error.message
  return t('common.failed')
}

/**
 * The account page, as on the web: how they sign in (adding the phone or
 * email they don't have yet), the name others see, country and language,
 * their roles with details to edit, light or dark, and signing out.
 */
export function Account() {
  const { t } = useI18n()
  // On a laptop the sidebar opens this page, and Back would lead nowhere new.
  const sidebarPage = useIsTabRoot()
  const { user, signOut } = useAuth()
  if (!user) return null
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))

  return (
    <Screen header={sidebarPage ? undefined : <BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('account.title')}</Text>
      <SignInWith />
      <AboutYou />
      <Roles />
      <Appearance />
      <Button variant="secondary" label={t('home.signOut')} onPress={signOut} />
    </Screen>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <Text variant="label" color="muted">
        {title}
      </Text>
      {children}
    </View>
  )
}

/** Phone and email; whichever they signed up without can be added. */
function SignInWith() {
  const { t } = useI18n()
  const { user } = useAuth()
  const [adding, setAdding] = useState<'phone' | 'email' | null>(null)
  if (!user) return null

  return (
    <Card title={t('account.signInWith')}>
      <Row label={t('signIn.phone.label')}>
        {user.phone_number ? (
          <Text>{formatPhone(user.phone_number)}</Text>
        ) : adding !== 'phone' ? (
          <Button variant="secondary" label={t('account.addPhone')} onPress={() => setAdding('phone')} />
        ) : null}
      </Row>
      {!user.phone_number && adding === 'phone' && <AddPhone onDone={() => setAdding(null)} />}
      <Row label={t('signIn.email.label')}>
        {user.email ? (
          <Text>{user.email}</Text>
        ) : adding !== 'email' ? (
          <Button variant="secondary" label={t('account.addEmail')} onPress={() => setAdding('email')} />
        ) : null}
      </Row>
      {!user.email && adding === 'email' && <AddEmail onDone={() => setAdding(null)} />}
      {!user.phone_number && adding !== 'phone' && (
        <Text variant="small" color="muted">
          {t('account.phoneWhy', { who: t(whoCanReachYouKey(user.roles.map((r) => r.slug))) })}
        </Text>
      )}
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text color="muted">{label}</Text>
      {children}
    </View>
  )
}

/** A code texted to the number; it's only added once confirmed. */
function AddPhone({ onDone }: { onDone: () => void }) {
  const { t } = useI18n()
  const auth = useAuth()
  const phone = usePhoneField(auth.user?.country)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [debugCode, setDebugCode] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(messageFor(err, t))
    } finally {
      setBusy(false)
    }
  }

  function send() {
    if (!phone.value) return setFieldError(t('signIn.phone.empty'))
    setFieldError(null)
    const number = phone.value
    void run(async () => {
      const { debugCode } = await auth.requestPhoneAdd(number)
      setDebugCode(debugCode ?? null)
      setSentTo(number)
    })
  }

  function confirm() {
    const digits = code.replace(/\D/g, '')
    if (!CODE.test(digits) || !sentTo) return setFieldError(t('signIn.code.invalid'))
    setFieldError(null)
    void run(async () => {
      await auth.confirmPhoneAdd(sentTo, digits)
      onDone()
    })
  }

  if (sentTo) {
    return (
      <>
        <Text color="muted">{t('welcome.phone.sent', { phone: formatPhone(sentTo) })}</Text>
        {debugCode && <Message>{t('signIn.code.dev', { code: debugCode })}</Message>}
        <TextField
          label={t('signIn.code.label')}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChangeText={setCode}
          onSubmitEditing={confirm}
          error={fieldError}
        />
        {error && <Message tone="risk">{error}</Message>}
        <Button label={busy ? t('welcome.phone.checking') : t('welcome.phone.confirm')} busy={busy} onPress={confirm} />
        <Button variant="secondary" label={t('welcome.phone.otherNumber')} onPress={() => setSentTo(null)} />
      </>
    )
  }
  return (
    <>
      <PhoneField field={phone} label={t('signIn.phone.label')} error={fieldError} onSubmitEditing={send} />
      {error && <Message tone="risk">{error}</Message>}
      <Button label={busy ? t('welcome.phone.sending') : t('welcome.phone.send')} busy={busy} onPress={send} />
      <Button variant="secondary" label={t('account.cancel')} disabled={busy} onPress={onDone} />
    </>
  )
}

/** A link emailed to the address; opening it (on any device) adds it. */
function AddEmail({ onDone }: { onDone: () => void }) {
  const { t } = useI18n()
  const auth = useAuth()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [debugLink, setDebugLink] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function send() {
    const address = email.trim().toLowerCase()
    if (!EMAIL.test(address)) return setFieldError(t('signIn.email.invalid'))
    setFieldError(null)
    setError(null)
    setBusy(true)
    try {
      const { debugLink } = await auth.requestEmailAdd(address)
      setDebugLink(debugLink ?? null)
      setSent(true)
    } catch (err) {
      setError(messageFor(err, t))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <>
        <Message tone="good">{t('account.emailSent', { email: email.trim().toLowerCase() })}</Message>
        {debugLink && (
          <Button variant="secondary" label={t('account.emailDev')} onPress={() => Linking.openURL(debugLink)} />
        )}
        <Button variant="secondary" label={t('common.close')} onPress={onDone} />
      </>
    )
  }
  return (
    <>
      <TextField
        label={t('signIn.email.label')}
        placeholder={t('signIn.email.placeholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={send}
        error={fieldError}
      />
      {error && <Message tone="risk">{error}</Message>}
      <Button label={busy ? t('welcome.phone.sending') : t('account.sendLink')} busy={busy} onPress={send} />
      <Button variant="secondary" label={t('account.cancel')} disabled={busy} onPress={onDone} />
    </>
  )
}

/** The name others see, country and language. */
function AboutYou() {
  const { t, language: shown } = useI18n()
  const { user, updateAccount } = useAuth()
  const [displayName, setDisplayName] = useState(user?.display_name ?? '')
  const [country, setCountry] = useState(user?.country ?? '')
  const [language, setLanguage] = useState<Language>(user?.language || 'en')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const countries = useMemo(
    () => countryOptions(shown).map((c) => ({ value: c.code, label: c.name, leading: flag(c.code) })),
    [shown],
  )

  async function save() {
    if (!displayName.trim()) return setNameError(t('details.required'))
    setNameError(null)
    setBusy(true)
    setSaved(false)
    setError(null)
    try {
      await updateAccount({ display_name: displayName.trim(), country, language })
      setSaved(true)
    } catch (err) {
      setError(messageFor(err, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={t('welcome.name.title')}>
      <TextField
        label={t('welcome.name.public')}
        hint={t('welcome.name.publicHint')}
        autoComplete="name"
        value={displayName}
        onChangeText={(value) => {
          setDisplayName(value)
          setSaved(false)
        }}
        error={nameError}
      />
      <ChoiceField
        label={t('welcome.place.country')}
        choices={countries}
        value={country}
        onChange={(value) => {
          setCountry(value)
          setSaved(false)
        }}
        searchLabel={t('countries.search')}
      />
      {country !== user?.country && (
        <Text variant="small" color="muted">
          {t('account.countryChanged')}
        </Text>
      )}
      <ChipGroup
        legend={t('welcome.place.language')}
        single
        options={(Object.keys(LANGUAGES) as Language[]).map((code) => ({
          value: code,
          label: LANGUAGES[code].nativeName,
        }))}
        value={[language]}
        onChange={([code]) => {
          setLanguage(code as Language)
          setSaved(false)
        }}
      />
      {error && <Message tone="risk">{error}</Message>}
      {saved && <Message tone="good">{t('account.saved')}</Message>}
      <Button label={busy ? t('common.saving') : t('account.save')} busy={busy} onPress={save} />
    </Card>
  )
}

/** The roles chosen while setting up, each with details to edit; and roles given by AgriFlow's team. */
function Roles() {
  const { t } = useI18n()
  const { user } = useAuth()
  const palette = usePalette()
  const [profiles, setProfiles] = useState<Profile[] | null>(null)
  const [options, setOptions] = useState<SetupOptions | null>(null)
  const [editing, setEditing] = useState<SelfServeRole | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const country = user?.country ?? ''

  useEffect(() => {
    let current = true
    Promise.all([api.getProfiles(), api.getSetupOptions(country)])
      .then(([p, o]) => {
        if (!current) return
        setProfiles(p)
        setOptions(o)
      })
      .catch((err) => current && setError(messageFor(err, t)))
    return () => {
      current = false
    }
  }, [country, attempt, t])

  const given = user?.roles.filter((r) => !(ROLE_ORDER as readonly string[]).includes(r.slug)) ?? []

  return (
    <Card title={t('account.roles')}>
      {error ? (
        <>
          <Message tone="risk">{error}</Message>
          <Button
            variant="secondary"
            label={t('common.tryAgain')}
            onPress={() => {
              setError(null)
              setAttempt((a) => a + 1)
            }}
          />
        </>
      ) : !profiles || !options ? (
        <Text color="muted">{t('common.loading')}</Text>
      ) : (
        <>
          {profiles.map((profile, i) => {
            const role = t(`welcome.role.${profile.role}`)
            return (
              <View
                key={profile.role}
                style={[
                  styles.role,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.border },
                ]}
              >
                <View style={styles.roleTop}>
                  <Text variant="heading" style={styles.roleName}>
                    {role}
                  </Text>
                  <Text
                    variant="caption"
                    color={
                      profile.verification === 'verified'
                        ? 'good'
                        : profile.verification === 'rejected'
                          ? 'risk'
                          : 'muted'
                    }
                  >
                    {t(`verification.${profile.verification}`)}
                  </Text>
                </View>
                {editing === profile.role ? (
                  <RoleDetailsForm
                    role={profile.role}
                    options={options}
                    initial={profile}
                    submitLabel={t('account.saveDetails')}
                    onSubmit={async (details) => {
                      const updated = await api.updateProfile(profile.role, details)
                      setProfiles((list) => list?.map((p) => (p.role === updated.role ? updated : p)) ?? null)
                      setEditing(null)
                    }}
                    secondary={
                      <Button variant="secondary" label={t('account.cancel')} onPress={() => setEditing(null)} />
                    }
                  />
                ) : (
                  <Button
                    variant="secondary"
                    label={t('account.editDetails')}
                    accessibilityLabel={t('account.editDetailsFor', { role })}
                    onPress={() => setEditing(profile.role)}
                  />
                )}
              </View>
            )
          })}
          {given.map((role) => (
            <View key={role.slug} style={styles.roleTop}>
              <Text variant="heading">{role.name}</Text>
              <Text variant="caption" color="muted">
                {t('account.givenByTeam')}
              </Text>
            </View>
          ))}
          {profiles.length < ROLE_ORDER.length && (
            <Button variant="secondary" label={t('account.addRole')} onPress={() => router.push('/add-role')} />
          )}
        </>
      )}
    </Card>
  )
}

const THEMES: ThemeChoice[] = ['system', 'light', 'dark']

/** Light, dark or the device's setting, kept on this device. */
function Appearance() {
  const { t } = useI18n()
  const { choice, choose } = useThemePreference()
  return (
    <Card title={t('account.appearance')}>
      <ChipGroup
        legend={t('account.theme')}
        single
        options={THEMES.map((value) => ({ value, label: t(`account.theme.${value}`) }))}
        value={[choice]}
        onChange={([value]) => value && choose(value as ThemeChoice)}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  role: { gap: space.sm, paddingTop: space.sm },
  roleTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  roleName: { flexShrink: 1 },
})

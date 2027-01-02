import { router } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useAuth } from '@/auth'
import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Message } from '@/components/message'
import { PhoneField, usePhoneField } from '@/components/phone-field'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TopBar } from '@/components/top-bar'
import { useI18n } from '@/i18n'
import { formatPhone } from '@/lib/phone'
import type { AssistedFarmer } from '@/onboarding'
import { radius, space, usePalette } from '@/theme'
import { useIsTabRoot } from '@/navigation/use-tabs'

import { messageFor } from '../harvests/parts'
import { AssistedFlow, type AssistedDriver } from './flow'

/**
 * Accounts set up for farmers, for cooperative managers and field agents
 * (the web app's /set-up-farmers): the farmers they manage, and setting
 * up another.
 */
export function SetUpFarmers() {
  const { t } = useI18n()
  const tabRoot = useIsTabRoot()
  const { user } = useAuth()
  const [farmers, setFarmers] = useState<AssistedFarmer[] | null>(null)
  const [photoUploads, setPhotoUploads] = useState(false)
  const [areas, setAreas] = useState<string[]>([])
  const [ownCooperative, setOwnCooperative] = useState<string | null>(null)
  const [termsVersion, setTermsVersion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [settingUp, setSettingUp] = useState(false)
  // Where the Back link goes while setting up: the previous step, else the list.
  const [flowBack, setFlowBack] = useState<(() => void) | null>(null)

  const load = useCallback(() => {
    Promise.all([api.getAssistedFarmers(), api.getProfiles(), api.getOnboarding()])
      .then(([list, profiles, onboarding]) => {
        setFarmers(list.farmers)
        setPhotoUploads(list.photo_uploads)
        setAreas(list.areas ?? [])
        const cooperative = profiles.find((p) => p.role === 'cooperative')
        setOwnCooperative(cooperative && 'name' in cooperative ? cooperative.name : null)
        setTermsVersion(onboarding.terms_version)
      })
      .catch((err) => setError(messageFor(err, t, t('assisted.loadFailed'))))
  }, [t])
  useEffect(load, [load])

  const driver = useMemo<AssistedDriver | null>(
    () =>
      user && farmers
        ? {
            country: user.country,
            setUpBy: user.display_name,
            ownCooperative,
            photoUploads,
            areas,
            termsVersion,
            loadOptions: api.getSetupOptions,
            async requestCode(phone) {
              const { debug_code } = await api.requestConsentCode(phone)
              if (__DEV__ && debug_code) console.info(`[AgriFlow dev] Consent code for ${phone}: ${debug_code}`)
              return { debugCode: debug_code }
            },
            setUp: api.setUpFarmer,
            async uploadForm(id, photo) {
              await api.uploadConsentForm(id, photo)
            },
          }
        : null,
    [user, farmers, ownCooperative, photoUploads, areas, termsVersion],
  )

  const back = () => {
    if (settingUp) {
      if (flowBack) flowBack()
      else setSettingUp(false)
    } else if (router.canGoBack()) router.back()
    else router.replace('/home')
  }

  return (
    <Screen header={tabRoot && !settingUp ? <TopBar /> : <BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('assisted.title')}</Text>
      {error ? (
        <Message tone="risk">{error}</Message>
      ) : !farmers || !driver ? (
        <Text color="muted">{t('common.loading')}</Text>
      ) : settingUp ? (
        <AssistedFlow
          driver={driver}
          onStepChange={(stepBack) => setFlowBack(() => stepBack)}
          onDone={() => {
            setSettingUp(false)
            load()
          }}
        />
      ) : (
        <>
          <Text color="muted">{t('assisted.intro')}</Text>
          <Button label={t('assisted.start')} onPress={() => setSettingUp(true)} />
          <Text variant="heading">{t('assisted.manage', { count: farmers.length })}</Text>
          {farmers.length ? null : <Text color="muted">{t('assisted.nobody')}</Text>}
          {farmers.map((f) => (
            <ManagedFarmer key={f.id} farmer={f} country={user?.country} onChange={load} />
          ))}
        </>
      )}
    </Screen>
  )
}

function ManagedFarmer({
  farmer,
  country,
  onChange,
}: {
  farmer: AssistedFarmer
  country?: string
  onChange: () => void
}) {
  const { t } = useI18n()
  const palette = usePalette()
  const phone = usePhoneField(country)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const place = [farmer.district, farmer.region].filter(Boolean).join(', ')
  const agreed =
    farmer.consent_method === 'paper'
      ? `${t('assisted.agreedPaper')}${farmer.has_form_photo ? '' : ` ${t('assisted.noPhoto')}`}`
      : t('assisted.agreedCode')
  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}>
      <Text variant="label">{farmer.name}</Text>
      <Text variant="small" color="muted">
        {[place, farmer.cooperative, agreed].filter(Boolean).join(' · ')}
      </Text>
      {farmer.phone_number ? (
        <Text variant="small">{formatPhone(farmer.phone_number)}</Text>
      ) : adding ? (
        <>
          <PhoneField field={phone} label={t('assisted.addPhoneLabel', { name: farmer.name })} />
          {error ? <Message tone="risk">{error}</Message> : null}
          <Button
            label={t('assisted.addPhoneButton')}
            disabled={!phone.value}
            onPress={async () => {
              setError(null)
              try {
                await api.addAssistedPhone(farmer.id, phone.value)
                onChange()
              } catch (err) {
                setError(messageFor(err, t, t('common.failed')))
              }
            }}
          />
        </>
      ) : (
        <Button variant="secondary" label={t('assisted.addPhone')} onPress={() => setAdding(true)} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
})

import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useAuth } from '@/auth'
import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import { useIsTabRoot } from '@/navigation/use-tabs'
import type { Option, Profile } from '@/onboarding'
import { formatKg, presetPeriod, type Period, type PeriodPreset } from '@/production/harvests'
import { space } from '@/theme'

import { HarvestForm, HarvestList, HarvestTotals, messageFor, PeriodPicker, Section } from './parts'

/** The crop list: the account's own crops first. */
function cropsFirst(all: Option[], own: string[]): Option[] {
  return [...all.filter((c) => own.includes(c.value)), ...all.filter((c) => !own.includes(c.value))]
}

/**
 * Harvests, as on the web (/harvests): a farmer records theirs and sees
 * totals for a period; a cooperative's manager sees its confirmed members'
 * totals and records harvests for members without a phone.
 */
export function Harvests() {
  const { t } = useI18n()
  // On a laptop the sidebar opens this page, and Back would lead nowhere new.
  const sidebarPage = useIsTabRoot()
  const { user } = useAuth()
  const [profiles, setProfiles] = useState<Profile[] | null>(null)
  const [crops, setCrops] = useState<Option[]>([])
  const [error, setError] = useState<string | null>(null)
  const [preset, setPreset] = useState<PeriodPreset>('quarter')
  const [period, setPeriod] = useState<Period>(() => presetPeriod('quarter'))
  const country = user?.country

  useEffect(() => {
    if (country === undefined) return
    Promise.all([api.getProfiles(), api.getSetupOptions(country)])
      .then(([p, options]) => {
        setProfiles(p)
        const own = p.flatMap((profile) => ('crops' in profile ? profile.crops : []))
        setCrops(cropsFirst(options.crops, own))
      })
      .catch((err) => setError(messageFor(err, t, t('harvests.loadFailed'))))
  }, [country, t])

  const farmer = profiles?.some((p) => p.role === 'farmer')
  const manager = profiles?.some((p) => p.role === 'cooperative')
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))

  return (
    <Screen header={sidebarPage ? undefined : <BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('harvests.title')}</Text>
      {error ? (
        <Message tone="risk">{error}</Message>
      ) : !profiles ? (
        <Text color="muted">{t('common.loading')}</Text>
      ) : (
        <>
          <Section>
            <PeriodPicker
              preset={preset}
              period={period}
              onChange={(p, next) => {
                setPreset(p)
                setPeriod(next)
              }}
            />
          </Section>
          {farmer ? <MyHarvests period={period} crops={crops} /> : null}
          {manager ? <MembersHarvests period={period} crops={crops} /> : null}
          {!farmer && !manager ? <Text>{t('harvests.notForYou')}</Text> : null}
        </>
      )}
    </Screen>
  )
}

function MyHarvests({ period, crops }: { period: Period; crops: Option[] }) {
  const { t } = useI18n()
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getHarvests>> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .getHarvests(period)
      .then(setData)
      .catch((err) => setError(messageFor(err, t, t('harvests.loadFailed'))))
  }, [period, t])
  useEffect(load, [load])

  return (
    <>
      <Section>
        <Text variant="heading">{t('harvests.yours')}</Text>
        {error ? (
          <Message tone="risk">{error}</Message>
        ) : !data ? (
          <Text color="muted">{t('common.loading')}</Text>
        ) : (
          <>
            <HarvestTotals totals={data.totals} />
            <HarvestList
              records={data.harvests}
              onRemove={async (h) => {
                await api.removeHarvest(h.id)
                load()
              }}
            />
          </>
        )}
      </Section>
      {crops.length ? (
        <Section>
          <Text variant="heading">{t('harvests.record')}</Text>
          <HarvestForm
            crops={crops}
            onSubmit={async (harvest) => {
              await api.recordHarvest(harvest)
              load()
            }}
          />
        </Section>
      ) : null}
    </>
  )
}

function MembersHarvests({ period, crops }: { period: Period; crops: Option[] }) {
  const { t } = useI18n()
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getCooperativeHarvests>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recordingFor, setRecordingFor] = useState<api.MemberHarvests | null>(null)

  const load = useCallback(() => {
    api
      .getCooperativeHarvests(period)
      .then(setData)
      .catch((err) => setError(messageFor(err, t, t('harvests.loadFailed'))))
  }, [period, t])
  useEffect(load, [load])

  if (error) return <Message tone="risk">{error}</Message>
  if (!data) return <Text color="muted">{t('common.loading')}</Text>
  return (
    <>
      <Section>
        <Text variant="heading">{t('harvests.members', { name: data.cooperative })}</Text>
        <Text variant="small" color="muted">
          {t('harvests.membersOnly')}
        </Text>
        <HarvestTotals totals={data.totals} />
      </Section>
      <Section>
        <Text variant="heading">{t('harvests.byMember')}</Text>
        {data.members.length ? null : <Text color="muted">{t('harvests.noMembers')}</Text>}
        {data.members.map((m) => {
          const name = m.name || t('members.aFarmer')
          return (
            <View key={m.membership_id} style={styles.member}>
              <Text variant="label">{`${name} · ${formatKg(m.kg)}`}</Text>
              <Button
                variant="secondary"
                label={t('harvests.recordFor', { name })}
                onPress={() => setRecordingFor(m)}
              />
              <HarvestList
                records={m.harvests}
                canRemove={(h) => !h.recorded_by_farmer}
                onRemove={async (h) => {
                  await api.removeHarvest(h.id)
                  load()
                }}
              />
              {recordingFor?.membership_id === m.membership_id && crops.length ? (
                <HarvestForm
                  crops={crops}
                  submitLabel={t('harvests.recordFor', { name })}
                  onSubmit={async (harvest) => {
                    await api.recordMemberHarvest(m.membership_id, harvest)
                    load()
                  }}
                />
              ) : null}
            </View>
          )
        })}
      </Section>
    </>
  )
}

const styles = StyleSheet.create({
  member: { gap: space.sm, paddingVertical: space.sm },
})

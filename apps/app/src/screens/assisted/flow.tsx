import * as ImagePicker from 'expo-image-picker'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { ApiError, OfflineError } from '@/auth'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/checkbox'
import { ChipGroup } from '@/components/chip-group'
import { Message } from '@/components/message'
import { PhoneField, usePhoneField } from '@/components/phone-field'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { useI18n, type Translate } from '@/i18n'
import { printConsentForm } from '@/lib/consent-form'
import { formatPhone } from '@/lib/phone'
import { newRequestKey } from '@/lib/request-key'
import type {
  AssistedFarmer,
  ConsentMethod,
  FarmerDetails,
  NewAssistedFarmer,
  PersonalDetails,
  SetupOptions,
} from '@/onboarding'
import { isoDate } from '@/production/harvests'
import { radius, space, usePalette } from '@/theme'

import { AboutStep, type About } from '../welcome/flow'
import { RoleDetailsForm } from '../welcome/role-details'

export interface PickedPhoto {
  uri: string
  name: string
  type: string
}

/**
 * Where the flow reads from and saves to (the web app's AssistedDriver):
 * the API for real accounts. Each call may throw an ApiError.
 */
export interface AssistedDriver {
  country: string
  /** Who is setting the account up, for the paper form. */
  setUpBy: string
  /** A manager's own cooperative (farmers join it); null for field agents, who choose one. */
  ownCooperative: string | null
  photoUploads: boolean
  /** A field agent's regions, where they set farmers up; empty: anywhere in the country. */
  areas?: string[]
  termsVersion: string
  loadOptions: (country: string) => Promise<SetupOptions>
  requestCode: (phone: string) => Promise<{ debugCode?: string }>
  setUp: (farmer: NewAssistedFarmer) => Promise<AssistedFarmer>
  uploadForm: (farmerId: number, photo: PickedPhoto) => Promise<void>
}

/** Only a field agent's regions to choose from, where the country has a list (none assigned: all). */
export function inAreas(options: SetupOptions, areas: string[]): SetupOptions {
  if (!areas.length || !options.regions) return options
  return { ...options, regions: options.regions.filter((r) => areas.includes(r.name)) }
}

function listOf(items: string[], t: Translate): string {
  return items.length > 1
    ? t('welcome.role.and', { first: items.slice(0, -1).join(', '), second: items.at(-1)! })
    : items[0]
}

type Step = 'about' | 'phone' | 'farm' | 'agreement' | 'done'
const STEPS: Step[] = ['about', 'phone', 'farm', 'agreement']

const EMPTY_ABOUT: About = {
  legalName: '',
  publicName: '',
  publicNameEdited: false,
  day: '',
  month: '',
  year: '',
  gender: '',
  guardianName: '',
  guardianRelationship: '',
}

function messageFor(error: unknown, t: Translate): string {
  if (error instanceof OfflineError) return t('common.offline')
  if (error instanceof ApiError) {
    return Object.keys(error.fields).length ? Object.values(error.fields).flat().join(' ') : error.message
  }
  return t('common.failed')
}

/**
 * Setting up an account for a farmer, by their cooperative's manager or a
 * field agent: who they are, their phone if they have one, their farm, and
 * their agreement (a code they read out, or a signed paper form).
 */
export function AssistedFlow({
  driver,
  onDone,
  onStepChange,
}: {
  driver: AssistedDriver
  onDone: () => void
  /** Lets the screen's Back link step back through the flow. */
  onStepChange?: (back: (() => void) | null) => void
}) {
  const { t } = useI18n()
  const palette = usePalette()
  const [step, setStep] = useState<Step>('about')
  const [about, setAbout] = useState<About>(EMPTY_ABOUT)
  const guardianPhone = usePhoneField(driver.country)
  const phone = usePhoneField(driver.country)
  const [personal, setPersonal] = useState<{ details: PersonalDetails; publicName: string } | null>(null)
  const [farm, setFarm] = useState<(Partial<FarmerDetails> & { cooperative_id?: number | null }) | null>(null)
  const [options, setOptions] = useState<SetupOptions | null>(null)
  const [created, setCreated] = useState<AssistedFarmer | null>(null)
  // Sending this form again returns the account it already set up.
  const [requestKey] = useState(newRequestKey)

  useEffect(() => {
    driver.loadOptions(driver.country).then(
      (loaded) => setOptions(inAreas(loaded, driver.areas ?? [])),
      () => setOptions(null),
    )
  }, [driver])

  const index = STEPS.indexOf(step)
  useEffect(() => {
    onStepChange?.(index > 0 ? () => setStep(STEPS[index - 1]) : null)
  }, [index, onStepChange])

  const cooperativeName =
    driver.ownCooperative ?? options?.cooperatives.find((c) => c.id === farm?.cooperative_id)?.name ?? null

  return (
    <View style={styles.stack}>
      {step !== 'done' ? (
        <View style={styles.progress}>
          <Text variant="caption" color="muted">
            {t('assisted.progress', { step: index + 1, total: STEPS.length })}
          </Text>
          <View style={[styles.track, { backgroundColor: palette.border }]}>
            <View
              style={[styles.bar, { width: `${((index + 1) / STEPS.length) * 100}%`, backgroundColor: palette.action }]}
            />
          </View>
        </View>
      ) : null}
      <Text variant="heading">{t(`assisted.step.${step}`)}</Text>

      {step === 'about' ? (
        <AboutStep
          forSomeoneElse
          about={about}
          setAbout={setAbout}
          guardianPhone={guardianPhone}
          onSave={async (details, publicName) => setPersonal({ details, publicName })}
          onDone={() => setStep('phone')}
        />
      ) : null}

      {step === 'phone' ? (
        <>
          <Text color="muted">{t('assisted.phone.body')}</Text>
          <PhoneField field={phone} label={t('assisted.phone.label')} />
          <Button
            label={phone.value ? t('common.continue') : t('assisted.phone.none')}
            onPress={() => setStep('farm')}
          />
        </>
      ) : null}

      {step === 'farm' ? (
        options ? (
          <>
            {driver.areas?.length ? (
              <Text color="muted">{t('assisted.farm.areas', { regions: listOf(driver.areas, t) })}</Text>
            ) : null}
            <RoleDetailsForm
              role="farmer"
              options={options}
              submitLabel={t('common.continue')}
              fixedCooperative={driver.ownCooperative ?? undefined}
              onSubmit={async (details) => {
                setFarm(details)
                setStep('agreement')
              }}
            />
          </>
        ) : (
          <Text color="muted">{t('common.loading')}</Text>
        )
      ) : null}

      {step === 'agreement' && personal ? (
        <Agreement
          driver={driver}
          farmerName={personal.details.legal_name}
          phone={phone.value}
          cooperative={cooperativeName}
          onSetUp={async (consent, photo) => {
            const { cooperative_id, ...farmDetails } = farm ?? {}
            const result = await driver.setUp({
              display_name: personal.publicName,
              phone_number: phone.value,
              personal: personal.details,
              farm: farmDetails,
              cooperative_id: driver.ownCooperative ? null : (cooperative_id ?? null),
              ...consent,
              request_key: requestKey,
            })
            if (photo) await driver.uploadForm(result.id, photo)
            setCreated(result)
            setStep('done')
          }}
        />
      ) : null}

      {step === 'done' && created ? (
        <>
          <Text>
            {created.cooperative
              ? t('assisted.doneMember', { name: created.name, cooperative: created.cooperative })
              : t('assisted.done', { name: created.name })}
          </Text>
          <Button
            label={t('assisted.another')}
            onPress={() => {
              setAbout(EMPTY_ABOUT)
              phone.setNumber('')
              guardianPhone.setNumber('')
              setPersonal(null)
              setFarm(null)
              setCreated(null)
              setStep('about')
            }}
          />
          <Button variant="secondary" label={t('assisted.finish')} onPress={onDone} />
        </>
      ) : null}
    </View>
  )
}

/** How the farmer agrees: a code read out, or a signed paper form (and its photo). */
function Agreement({
  driver,
  farmerName,
  phone,
  cooperative,
  onSetUp,
}: {
  driver: AssistedDriver
  farmerName: string
  phone: string
  cooperative: string | null
  onSetUp: (
    consent: Pick<NewAssistedFarmer, 'consent_method' | 'consent_code' | 'signed_paper_form'>,
    photo: PickedPhoto | null,
  ) => Promise<void>
}) {
  const { t } = useI18n()
  const [method, setMethod] = useState<ConsentMethod>(phone ? 'sms_code' : 'paper')
  const [codeSent, setCodeSent] = useState(false)
  const [debugCode, setDebugCode] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [signed, setSigned] = useState(false)
  const [photo, setPhoto] = useState<PickedPhoto | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Set at once, unlike busy, so a quick double tap is ignored.
  const inFlight = useRef(false)

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(messageFor(err, t))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  async function pick(camera: boolean) {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) return
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 }
    const result = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options)
    const asset = result.canceled ? null : result.assets[0]
    if (asset) {
      setPhoto({ uri: asset.uri, name: asset.fileName ?? 'consent-form.jpg', type: asset.mimeType ?? 'image/jpeg' })
    }
  }

  const methods: ConsentMethod[] = phone ? ['sms_code', 'paper'] : ['paper']
  const ready = method === 'sms_code' ? /^\d{6}$/.test(code.trim()) : signed

  return (
    <View style={styles.stack}>
      <Text color="muted">{t('assisted.agreement.body', { name: farmerName })}</Text>
      <ChipGroup
        legend={t('assisted.agreement.how')}
        single
        options={methods.map((m) => ({
          value: m,
          label: t(m === 'sms_code' ? 'assisted.agreement.code' : 'assisted.agreement.paper'),
        }))}
        value={[method]}
        onChange={([m]) => setMethod(m as ConsentMethod)}
      />
      {!phone ? (
        <Text variant="small" color="muted">
          {t('assisted.agreement.noPhone')}
        </Text>
      ) : null}

      {method === 'sms_code' ? (
        <>
          <Text>{t('assisted.code.body', { phone: formatPhone(phone) })}</Text>
          <Button
            variant="secondary"
            label={codeSent ? t('assisted.code.again') : t('assisted.code.send')}
            disabled={busy}
            onPress={() =>
              run(async () => {
                const { debugCode } = await driver.requestCode(phone)
                setDebugCode(debugCode ?? null)
                setCodeSent(true)
              })
            }
          />
          {debugCode ? <Message>{t('signIn.code.dev', { code: debugCode })}</Message> : null}
          {codeSent ? (
            <TextField
              label={t('assisted.code.label')}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              maxLength={6}
              value={code}
              onChangeText={setCode}
            />
          ) : null}
        </>
      ) : (
        <>
          <Text>{t('assisted.paper.body')}</Text>
          <Button
            variant="secondary"
            label={t('assisted.paper.print')}
            onPress={() =>
              run(() =>
                printConsentForm({
                  farmerName,
                  setUpBy: driver.setUpBy,
                  cooperative,
                  date: isoDate(new Date()),
                  termsVersion: driver.termsVersion,
                }),
              )
            }
          />
          {driver.photoUploads ? (
            <View style={styles.stack}>
              <Text variant="label">{t('assisted.paper.photo')}</Text>
              <View style={styles.row}>
                <Button
                  style={styles.half}
                  variant="secondary"
                  label={t('assisted.paper.takePhoto')}
                  onPress={() => void pick(true)}
                />
                <Button
                  style={styles.half}
                  variant="secondary"
                  label={t('assisted.paper.choosePhoto')}
                  onPress={() => void pick(false)}
                />
              </View>
              {photo ? <Message tone="good">{t('assisted.paper.photoChosen')}</Message> : null}
            </View>
          ) : (
            <Text variant="small" color="muted">
              {t('assisted.paper.noStorage')}
            </Text>
          )}
          <Checkbox checked={signed} onChange={setSigned} label={t('assisted.paper.signed')}>
            <Text>{t('assisted.paper.signed')}</Text>
          </Checkbox>
        </>
      )}

      {error ? <Message tone="risk">{error}</Message> : null}
      <Button
        label={busy ? t('assisted.submitting') : t('assisted.submit')}
        busy={busy}
        disabled={!ready}
        onPress={() =>
          run(() =>
            onSetUp(
              method === 'sms_code'
                ? { consent_method: 'sms_code', consent_code: code.trim() }
                : { consent_method: 'paper', signed_paper_form: signed },
              method === 'paper' ? photo : null,
            ),
          )
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  progress: { gap: space.xs },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: radius.pill },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  half: { flexGrow: 1, flexBasis: 140 },
})

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Printer } from 'lucide-react'
import { Button, Card, inputClass, ProgressBar } from '@/components/ui'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { usePhoneField } from '@/components/ui/usePhoneField'
import { AboutStep, type About } from '@/components/onboarding/OnboardingFlow'
import { RoleDetailsForm } from '@/components/onboarding/RoleDetailsForm'
import { ErrorText, LabelledField } from '@/components/onboarding/fields'
import {
  ApiError,
  type AssistedFarmer,
  type ConsentMethod,
  type FarmerDetails,
  type NewAssistedFarmer,
  type SetupOptions,
} from '@/lib/apiClient'
import { printConsentForm } from '@/lib/consentForm'
import { isoDate } from '@/lib/harvests'
import { isMinor } from '@/lib/onboarding'
import { inAreas } from '@/lib/areas'
import { formatPhone } from '@/lib/phone'
import { newRequestKey } from '@/lib/requestKey'

/**
 * Where the flow reads from and saves to: the API for real accounts, or
 * nothing at all in the demo. Each call may throw an ApiError.
 */
export interface AssistedDriver {
  country: string
  /** Who is setting the account up, for the paper form ("Agnes M."). */
  setUpBy: string
  /** A manager's own cooperative (farmers join it); null for field agents, who choose one. */
  ownCooperative: string | null
  /** Whether a photo of the signed form can be stored here. */
  photoUploads: boolean
  /** A field agent's regions, where they set farmers up; empty: anywhere in the country. */
  areas?: string[]
  termsVersion: string
  loadOptions: (country: string) => Promise<SetupOptions>
  /** debugCode: a local API's; demoCode: the demo's (no text is sent). */
  requestCode: (phone: string) => Promise<{ debugCode?: string; demoCode?: string }>
  setUp: (farmer: NewAssistedFarmer) => Promise<AssistedFarmer>
  uploadForm: (farmerId: number, photo: File) => Promise<void>
}

type Step = 'about' | 'phone' | 'farm' | 'agreement' | 'done'
const STEPS: Step[] = ['about', 'phone', 'farm', 'agreement']
const TITLES: Record<Step, string> = {
  about: 'About the farmer',
  phone: 'Their phone',
  farm: 'Their farm',
  agreement: 'Their agreement',
  done: 'Account set up',
}

const EMPTY_ABOUT: About = {
  legalName: '',
  publicName: '',
  publicNameEdited: false,
  dateOfBirth: '',
  gender: '',
  guardianName: '',
  guardianRelationship: '',
}

/** "A", "A and B", "A, B and C". */
function listOf(items: string[]) {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]
}

function message(err: unknown) {
  return err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
}

/**
 * Setting up an account for a farmer, by their cooperative's manager or a
 * field agent: who they are (as on their ID), their phone if they have one,
 * their farm, and their agreement (a code they read out, or a signed paper
 * form). The farmer takes the account over by signing in with their phone.
 */
export function AssistedSignUp({ driver, onDone }: { driver: AssistedDriver; onDone: () => void }) {
  const [step, setStep] = useState<Step>('about')
  const [about, setAbout] = useState<About>(EMPTY_ABOUT)
  const guardianPhone = usePhoneField(driver.country)
  const phone = usePhoneField(driver.country)
  const [farm, setFarm] = useState<(Partial<FarmerDetails> & { cooperative_id?: number | null }) | null>(null)
  const [options, setOptions] = useState<SetupOptions | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [created, setCreated] = useState<AssistedFarmer | null>(null)
  // Sending this form again returns the account it already set up.
  const [requestKey] = useState(newRequestKey)

  useEffect(() => {
    driver
      .loadOptions(driver.country)
      .then((loaded) => setOptions(inAreas(loaded, driver.areas ?? [])))
      .catch((err) => setLoadError(message(err)))
  }, [driver])

  const index = STEPS.indexOf(step)
  const back = index > 0 && step !== 'done' ? () => setStep(STEPS[index - 1]) : undefined

  function farmer(
    consent: Pick<NewAssistedFarmer, 'consent_method' | 'consent_code' | 'signed_paper_form'>,
  ): NewAssistedFarmer {
    const minor = isMinor(about.dateOfBirth)
    const { cooperative_id, ...farmDetails } = farm ?? {}
    return {
      display_name: about.publicName.trim(),
      phone_number: phone.value,
      personal: {
        legal_name: about.legalName.trim(),
        date_of_birth: about.dateOfBirth,
        gender: about.gender,
        guardian_name: minor ? about.guardianName.trim() : '',
        guardian_relationship: minor ? about.guardianRelationship : '',
        guardian_phone: minor ? guardianPhone.value : '',
      },
      farm: farmDetails,
      cooperative_id: driver.ownCooperative ? null : (cooperative_id ?? null),
      ...consent,
      request_key: requestKey,
    }
  }

  const cooperativeName =
    driver.ownCooperative ?? options?.cooperatives.find((c) => c.id === farm?.cooperative_id)?.name ?? null

  return (
    <div className="flex w-full flex-col gap-4">
      {step !== 'done' && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-ink-600">
            Step {index + 1} of {STEPS.length}
          </p>
          <ProgressBar value={((index + 1) / STEPS.length) * 100} />
        </div>
      )}
      <Card className="w-full">
        <h2 className="font-display text-xl font-semibold text-ink-900">{TITLES[step]}</h2>
        <div className="mt-4">
          {step === 'about' && (
            <AboutStep
              forSomeoneElse
              about={about}
              setAbout={setAbout}
              guardianPhone={guardianPhone}
              save={async () => {}}
              onSaved={() => setStep('phone')}
            />
          )}

          {step === 'phone' && (
            <form
              className="flex flex-col gap-4"
              // The phone is optional here, unlike wherever else the field is used.
              noValidate
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                setStep('farm')
              }}
            >
              <p className="text-sm text-ink-600">
                If they have a phone, even a basic one, add it: they can sign in with it later and take the account
                over. Leave it empty if they don't have one; you can add it later.
              </p>
              <PhoneInput field={phone} label="Their phone number (optional)" />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <BackButton onClick={back} />
                <Button type="submit">{phone.value ? 'Continue' : 'Continue without a phone'}</Button>
              </div>
            </form>
          )}

          {step === 'farm' &&
            (loadError ? (
              <ErrorText messages={[loadError]} />
            ) : !options ? (
              <p className="text-sm text-ink-600">Loading…</p>
            ) : (
              <>
                {driver.areas?.length ? (
                  <p className="mb-4 text-sm text-ink-600">You set up farmers in {listOf(driver.areas)}.</p>
                ) : null}
                <RoleDetailsForm
                  role="farmer"
                  options={options}
                  initial={farm ?? undefined}
                  fixedCooperative={driver.ownCooperative ?? undefined}
                  submitLabel="Continue"
                  busyLabel="Continue"
                  secondary={<BackButton onClick={back} />}
                  onSubmit={async (details) => {
                    setFarm(details)
                    setStep('agreement')
                  }}
                />
              </>
            ))}

          {step === 'agreement' && (
            <Agreement
              driver={driver}
              farmerName={about.legalName.trim()}
              phone={phone.value}
              cooperative={cooperativeName}
              back={back}
              onSetUp={async (consent, photo) => {
                const result = await driver.setUp(farmer(consent))
                if (photo) await driver.uploadForm(result.id, photo)
                setCreated(result)
                setStep('done')
              }}
            />
          )}

          {step === 'done' && created && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-ink-700">
                {created.name}’s account is set up{created.cooperative ? `, as a member of ${created.cooperative}` : ''}
                . You manage it for them until they sign in with their own phone
                {created.phone_number ? ` (${formatPhone(created.phone_number)})` : ''}.
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={onDone}>
                  Done
                </Button>
                <Button
                  onClick={() => {
                    setAbout(EMPTY_ABOUT)
                    phone.setNumber('')
                    guardianPhone.setNumber('')
                    setFarm(null)
                    setCreated(null)
                    setStep('about')
                  }}
                >
                  Set up another farmer
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}

function BackButton({ onClick }: { onClick?: () => void }) {
  if (!onClick) return null
  return (
    <Button type="button" variant="ghost" onClick={onClick}>
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Back
    </Button>
  )
}

/** How the farmer agrees: a code read out, or a signed paper form (and its photo). */
function Agreement({
  driver,
  farmerName,
  phone,
  cooperative,
  back,
  onSetUp,
}: {
  driver: AssistedDriver
  farmerName: string
  phone: string
  cooperative: string | null
  back?: () => void
  onSetUp: (
    consent: Pick<NewAssistedFarmer, 'consent_method' | 'consent_code' | 'signed_paper_form'>,
    photo: File | null,
  ) => Promise<void>
}) {
  const [method, setMethod] = useState<ConsentMethod>(phone ? 'sms_code' : 'paper')
  const [codeSent, setCodeSent] = useState(false)
  const [shownCode, setShownCode] = useState<{ debug?: string; demo?: string }>({})
  const [code, setCode] = useState('')
  const [signed, setSigned] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [printBlocked, setPrintBlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Set at once, unlike busy, so a quick second click is ignored.
  const inFlight = useRef(false)

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(
        err instanceof ApiError && Object.keys(err.fields).length
          ? Object.values(err.fields).flat().join(' ')
          : message(err),
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const methods: { value: ConsentMethod; label: string; disabled?: boolean }[] = [
    { value: 'sms_code', label: 'A code to their phone', disabled: !phone },
    { value: 'paper', label: 'A signed paper form' },
  ]

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void run(() =>
          onSetUp(
            method === 'sms_code'
              ? { consent_method: 'sms_code', consent_code: code.trim() }
              : { consent_method: 'paper', signed_paper_form: signed },
            method === 'paper' ? photo : null,
          ),
        )
      }}
    >
      <p className="text-sm text-ink-600">
        Explain to {farmerName || 'the farmer'} what the account is for and who sees what, then record how they agreed.
      </p>
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-ink-600">How they agree</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {methods.map((m) => (
            <label
              key={m.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-ink-200 px-3 text-sm text-ink-800 has-[:checked]:border-primary-500 has-[:checked]:bg-primary-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
            >
              <input
                type="radio"
                name="consent-method"
                className="accent-primary-600"
                value={m.value}
                checked={method === m.value}
                disabled={m.disabled}
                onChange={() => setMethod(m.value)}
              />
              {m.label}
            </label>
          ))}
        </div>
        {!phone && <p className="mt-2 text-xs text-ink-500">Without a phone, they agree on paper.</p>}
      </fieldset>

      {method === 'sms_code' ? (
        <>
          <p className="text-sm text-ink-700">
            We’ll text a 6-digit code to {formatPhone(phone)}. Ask them to read it out to you.
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const { debugCode, demoCode } = await driver.requestCode(phone)
                setShownCode({ debug: debugCode, demo: demoCode })
                setCodeSent(true)
              })
            }
          >
            {codeSent ? 'Send a new code' : 'Text them a code'}
          </Button>
          {shownCode.demo && (
            <p className="rounded-lg bg-status-info-bg px-3 py-2 text-xs text-status-info">
              This is the demo, so no text was sent. Enter {shownCode.demo}.
            </p>
          )}
          {shownCode.debug && (
            <p className="rounded-lg bg-status-info-bg px-3 py-2 text-xs text-status-info">
              Dev mode — code is {shownCode.debug} (never shown outside DEBUG).
            </p>
          )}
          {codeSent && (
            <LabelledField label="The code they read out">
              {(props) => (
                <input
                  {...props}
                  className={inputClass}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              )}
            </LabelledField>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-ink-700">
            Print the form, read it through with them, and ask them to sign it or add their thumbprint.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setPrintBlocked(
                !printConsentForm({
                  farmerName,
                  setUpBy: driver.setUpBy,
                  cooperative,
                  date: isoDate(new Date()),
                  termsVersion: driver.termsVersion,
                }),
              )
            }
          >
            <Printer className="h-4 w-4" aria-hidden />
            Print the form
          </Button>
          {printBlocked && (
            <p className="text-xs text-status-risk">
              Your browser blocked the form’s window. Allow pop-ups for AgriFlow and try again.
            </p>
          )}
          {driver.photoUploads ? (
            <LabelledField label="Photo of the signed form" optional hint="JPEG, PNG or PDF, up to 5 MB.">
              {(props) => (
                <input
                  {...props}
                  type="file"
                  accept="image/*,application/pdf"
                  capture="environment"
                  className="text-sm text-ink-700 file:mr-3 file:rounded-full file:border file:border-ink-200 file:bg-surface file:px-4 file:py-2 file:text-sm file:font-medium"
                  onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                />
              )}
            </LabelledField>
          ) : (
            <p className="text-xs text-ink-500">
              Keep the signed form safe: photos of it can be added here once file storage is set up.
            </p>
          )}
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 p-3 text-sm text-ink-800">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary-600"
              checked={signed}
              onChange={(e) => setSigned(e.target.checked)}
            />
            <span>They signed the form (or added their thumbprint) in front of me.</span>
          </label>
        </>
      )}

      <ErrorText messages={error ? [error] : undefined} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <BackButton onClick={back} />
        <Button type="submit" disabled={busy || (method === 'sms_code' ? code.trim().length !== 6 : !signed)}>
          {busy ? 'Setting up…' : 'Set up their account'}
        </Button>
      </div>
    </form>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, UserPlus } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { AccountShell } from '@/components/layout/AccountShell'
import { PageLoading } from '@/components/layout/PageLoading'
import { RequireAccount } from '@/components/layout/RequireAccount'
import { Button, buttonClasses, Card } from '@/components/ui'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { usePhoneField } from '@/components/ui/usePhoneField'
import { AssistedSignUp, type AssistedDriver } from '@/components/assisted/AssistedSignUp'
import {
  addAssistedPhone,
  ApiError,
  getAssistedFarmers,
  getOnboarding,
  getProfiles,
  getSetupOptions,
  requestConsentCode,
  setUpFarmer,
  uploadConsentForm,
  type AssistedFarmer,
} from '@/lib/apiClient'
import { formatPhone } from '@/lib/phone'

/**
 * Accounts set up for farmers (/set-up-farmers), for cooperative managers
 * and field agents: the farmers they manage, and setting up another.
 */
export function SetUpFarmersPage() {
  return (
    <RequireAccount>
      <SetUpFarmers />
    </RequireAccount>
  )
}

function SetUpFarmers() {
  const { user } = useAuth()
  const [farmers, setFarmers] = useState<AssistedFarmer[] | null>(null)
  const [photoUploads, setPhotoUploads] = useState(false)
  const [areas, setAreas] = useState<string[]>([])
  const [ownCooperative, setOwnCooperative] = useState<string | null>(null)
  const [termsVersion, setTermsVersion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [settingUp, setSettingUp] = useState(false)

  const load = useCallback(() => {
    Promise.all([getAssistedFarmers(), getProfiles(), getOnboarding()])
      .then(([list, profiles, onboarding]) => {
        setFarmers(list.farmers)
        setPhotoUploads(list.photo_uploads)
        setAreas(list.areas ?? [])
        const cooperative = profiles.find((p) => p.role === 'cooperative')
        setOwnCooperative(cooperative && 'name' in cooperative ? cooperative.name : null)
        setTermsVersion(onboarding.terms_version)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Couldn't load the farmers you set up."))
  }, [])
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
            loadOptions: getSetupOptions,
            async requestCode(phone) {
              const { debug_code } = await requestConsentCode(phone)
              if (debug_code) console.info(`[AgriFlow dev] Consent code for ${phone}: ${debug_code}`)
              return { debugCode: debug_code }
            },
            setUp: setUpFarmer,
            async uploadForm(id, photo) {
              await uploadConsentForm(id, photo)
            },
          }
        : null,
    [user, farmers, ownCooperative, photoUploads, areas, termsVersion],
  )

  return (
    <AccountShell title="Farmers you set up">
      <div className="flex w-full max-w-2xl flex-col gap-4">
        <Link to="/home" className={`${buttonClasses('ghost', 'md')} self-start`}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Home
        </Link>
        {error ? (
          <Card>
            <p role="alert" className="text-sm text-status-risk">
              {error}
            </p>
          </Card>
        ) : !farmers || !driver ? (
          <PageLoading />
        ) : settingUp ? (
          <AssistedSignUp
            driver={driver}
            onDone={() => {
              setSettingUp(false)
              load()
            }}
          />
        ) : (
          <>
            <Card>
              <p className="text-sm text-ink-700">
                For farmers without a smartphone: set up their account with them, and manage it until they sign in with
                their own phone.
              </p>
              <Button className="mt-4" onClick={() => setSettingUp(true)}>
                <UserPlus className="h-4 w-4" aria-hidden />
                Set up a farmer’s account
              </Button>
            </Card>
            <Card>
              <h2 className="font-display text-lg font-semibold text-ink-900">You manage ({farmers.length})</h2>
              {farmers.length ? (
                <ul className="mt-3 flex flex-col divide-y divide-ink-100">
                  {farmers.map((f) => (
                    <ManagedFarmer key={f.id} farmer={f} onChange={load} country={user?.country} />
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-ink-600">Nobody yet.</p>
              )}
            </Card>
          </>
        )}
      </div>
    </AccountShell>
  )
}

function ManagedFarmer({
  farmer,
  onChange,
  country,
}: {
  farmer: AssistedFarmer
  onChange: () => void
  country?: string
}) {
  const [adding, setAdding] = useState(false)
  const phone = usePhoneField(country)
  const [error, setError] = useState<string | null>(null)
  const place = [farmer.district, farmer.region].filter(Boolean).join(', ')
  return (
    <li className="py-3 text-sm">
      <p className="font-medium text-ink-900">{farmer.name}</p>
      <p className="text-ink-600">
        {[place, farmer.cooperative, farmer.consent_method === 'paper' ? 'Agreed on paper' : 'Agreed by code']
          .filter(Boolean)
          .join(' · ')}
        {farmer.consent_method === 'paper' && !farmer.has_form_photo ? ' (no photo yet)' : ''}
      </p>
      {farmer.phone_number ? (
        <p className="text-ink-600">{formatPhone(farmer.phone_number)}</p>
      ) : adding ? (
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            setError(null)
            try {
              await addAssistedPhone(farmer.id, phone.value)
              onChange()
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
            }
          }}
        >
          <PhoneInput field={phone} label={`${farmer.name}’s phone number`} />
          {error && (
            <p role="alert" className="text-xs text-status-risk">
              {error}
            </p>
          )}
          <Button type="submit" disabled={!phone.value} className="self-start">
            Add the number
          </Button>
        </form>
      ) : (
        <Button variant="ghost" className="mt-1 px-0" onClick={() => setAdding(true)}>
          Add a phone number
        </Button>
      )}
    </li>
  )
}

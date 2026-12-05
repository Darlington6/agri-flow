import { useMemo } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, Info } from 'lucide-react'
import { PageHeader, buttonClasses } from '@/components/ui'
import { AssistedSignUp, type AssistedDriver } from '@/components/assisted/AssistedSignUp'
import { useSession } from '@/context/SessionContext'
import { farmerGroupById } from '@/data/cooperatives'
import { demoSetupOptions } from '@/data/setupOptions'
import { ApiError } from '@/lib/apiClient'
import { DEMO_MARKET } from '@/lib/market'

const DEMO_CODE = '123456'
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 300))

/**
 * The demo's version of setting up an account for a farmer without a
 * smartphone (/farmers/set-up), for the Cooperative and Field Agent roles:
 * the real screens, saving and sending nothing.
 */
export function DemoSetUpFarmerPage() {
  const { session } = useSession()
  const navigate = useNavigate()
  const group = session?.cooperativeId ? farmerGroupById(session.cooperativeId) : undefined

  const driver = useMemo<AssistedDriver>(
    () => ({
      country: DEMO_MARKET.country,
      setUpBy: session?.name ?? 'You',
      ownCooperative: group?.name ?? null,
      photoUploads: true,
      // The demo's field agent covers some regions, as staff assign them.
      areas: group ? [] : (session?.agentRegions ?? []),
      termsVersion: 'demo',
      loadOptions: async (country) => demoSetupOptions(country),
      async requestCode() {
        await pause()
        return { demoCode: DEMO_CODE }
      },
      async setUp(farmer) {
        await pause()
        if (farmer.consent_method === 'sms_code' && farmer.consent_code !== DEMO_CODE) {
          throw new ApiError('Incorrect code.', 400, { consent_code: ['Incorrect code.'] })
        }
        const options = demoSetupOptions(DEMO_MARKET.country)
        return {
          id: Date.now(),
          name: farmer.display_name,
          phone_number: farmer.phone_number || null,
          region: farmer.farm.region ?? '',
          district: farmer.farm.district ?? '',
          cooperative: group?.name ?? options.cooperatives.find((c) => c.id === farmer.cooperative_id)?.name ?? null,
          consent_method: farmer.consent_method,
          has_form_photo: false,
          managed_since: new Date().toISOString(),
        }
      },
      // The photo never leaves the browser in the demo.
      uploadForm: pause,
    }),
    [session?.name, session?.agentRegions, group],
  )

  if (session?.role !== 'Cooperative' && session?.role !== 'Field Agent') return <Navigate to="/farmers" replace />

  return (
    <div className="flex flex-col gap-6">
      <Link to="/farmers" className={`${buttonClasses('ghost', 'md')} self-start`}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {group ? 'Members' : 'Farmer Network'}
      </Link>
      <PageHeader
        title="Set up a farmer’s account"
        subtitle="For farmers without a smartphone: you set the account up with them and manage it until they sign in with their own phone."
      />
      <p className="flex max-w-2xl items-start gap-2 rounded-xl bg-status-info-bg p-3 text-xs text-status-info">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>This is the demo: nothing you enter is saved or sent, and no text message goes out.</span>
      </p>
      <div className="max-w-2xl">
        <AssistedSignUp driver={driver} onDone={() => navigate('/farmers')} />
      </div>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { AccountShell } from '@/components/layout/AccountShell'
import { PageLoading } from '@/components/layout/PageLoading'
import { RequireAccount } from '@/components/layout/RequireAccount'
import { Button, buttonClasses, Card } from '@/components/ui'
import { HarvestForm, HarvestList, HarvestTotals, PeriodPicker } from '@/components/harvests/Harvests'
import {
  ApiError,
  getCooperativeHarvests,
  getHarvests,
  getProfiles,
  getSetupOptions,
  recordHarvest,
  recordMemberHarvest,
  removeHarvest,
  type MemberHarvests,
  type Option,
  type Profile,
} from '@/lib/apiClient'
import {
  formatKg,
  presetPeriod,
  type CropTotal,
  type HarvestRecord,
  type Period,
  type PeriodPreset,
} from '@/lib/harvests'

/**
 * Harvests (/harvests): a farmer records theirs and sees totals for a
 * period; a cooperative's manager sees its confirmed members' totals and
 * records harvests for members without a phone. Both, for someone who is both.
 */
export function HarvestsPage() {
  return (
    <RequireAccount>
      <Harvests />
    </RequireAccount>
  )
}

function message(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback
}

/** The crop list: the account's own crops first. */
function cropsFirst(all: Option[], own: string[]): Option[] {
  return [...all.filter((c) => own.includes(c.value)), ...all.filter((c) => !own.includes(c.value))]
}

function Harvests() {
  const { user } = useAuth()
  const [profiles, setProfiles] = useState<Profile[] | null>(null)
  const [crops, setCrops] = useState<Option[]>([])
  const [error, setError] = useState<string | null>(null)
  const [preset, setPreset] = useState<PeriodPreset>('quarter')
  const [period, setPeriod] = useState<Period>(() => presetPeriod('quarter'))

  useEffect(() => {
    if (!user) return
    Promise.all([getProfiles(), getSetupOptions(user.country)])
      .then(([p, options]) => {
        setProfiles(p)
        const own = p.flatMap((profile) => ('crops' in profile ? profile.crops : []))
        setCrops(cropsFirst(options.crops, own))
      })
      .catch((err) => setError(message(err, "Couldn't load your harvests.")))
  }, [user])

  const farmer = profiles?.some((p) => p.role === 'farmer')
  const manager = profiles?.some((p) => p.role === 'cooperative')

  return (
    <AccountShell title="Harvests">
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
        ) : !profiles ? (
          <PageLoading />
        ) : (
          <>
            <Card>
              <PeriodPicker
                preset={preset}
                period={period}
                onChange={(p, next) => {
                  setPreset(p)
                  setPeriod(next)
                }}
              />
            </Card>
            {farmer && <MyHarvests period={period} crops={crops} />}
            {manager && <MembersHarvests period={period} crops={crops} />}
            {!farmer && !manager && (
              <Card>
                <p className="text-sm text-ink-700">Harvests are recorded by farmers and their cooperatives.</p>
              </Card>
            )}
          </>
        )}
      </div>
    </AccountShell>
  )
}

function MyHarvests({ period, crops }: { period: Period; crops: Option[] }) {
  const [data, setData] = useState<{ totals: CropTotal[]; harvests: HarvestRecord[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    getHarvests(period)
      .then(setData)
      .catch((err) => setError(message(err, "Couldn't load your harvests.")))
  }, [period])
  useEffect(load, [load])

  return (
    <>
      <Card>
        <h2 className="font-display text-lg font-semibold text-ink-900">Your harvests</h2>
        <div className="mt-3">
          {error ? (
            <p role="alert" className="text-sm text-status-risk">
              {error}
            </p>
          ) : !data ? (
            <PageLoading />
          ) : (
            <>
              <HarvestTotals totals={data.totals} />
              <div className="mt-2">
                <HarvestList
                  records={data.harvests}
                  onRemove={async (h) => {
                    await removeHarvest(h.id)
                    load()
                  }}
                />
              </div>
            </>
          )}
        </div>
      </Card>
      {crops.length > 0 && (
        <Card>
          <h2 className="font-display text-lg font-semibold text-ink-900">Record a harvest</h2>
          <div className="mt-3">
            <HarvestForm
              crops={crops}
              onSubmit={async (harvest) => {
                await recordHarvest(harvest)
                load()
              }}
            />
          </div>
        </Card>
      )}
    </>
  )
}

function MembersHarvests({ period, crops }: { period: Period; crops: Option[] }) {
  const [data, setData] = useState<{ cooperative: string; totals: CropTotal[]; members: MemberHarvests[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recordingFor, setRecordingFor] = useState<MemberHarvests | null>(null)

  const load = useCallback(() => {
    getCooperativeHarvests(period)
      .then(setData)
      .catch((err) => setError(message(err, "Couldn't load your members' harvests.")))
  }, [period])
  useEffect(load, [load])

  if (error)
    return (
      <Card>
        <p role="alert" className="text-sm text-status-risk">
          {error}
        </p>
      </Card>
    )
  if (!data) return <PageLoading />
  return (
    <>
      <Card>
        <h2 className="font-display text-lg font-semibold text-ink-900">{data.cooperative}: members’ harvests</h2>
        <p className="mt-1 text-sm text-ink-600">Confirmed members only.</p>
        <div className="mt-3">
          <HarvestTotals totals={data.totals} />
        </div>
      </Card>
      <Card>
        <h2 className="font-display text-lg font-semibold text-ink-900">By member</h2>
        {data.members.length ? (
          <ul className="mt-3 flex flex-col divide-y divide-ink-100">
            {data.members.map((m) => (
              <li key={m.membership_id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium text-ink-900">
                    {m.name || 'A farmer'} <span className="font-normal text-ink-600">· {formatKg(m.kg)}</span>
                  </p>
                  <Button variant="outline" onClick={() => setRecordingFor(m)}>
                    Record for {m.name || 'this farmer'}
                  </Button>
                </div>
                <HarvestList
                  records={m.harvests}
                  canRemove={(h) => !h.recorded_by_farmer}
                  onRemove={async (h) => {
                    await removeHarvest(h.id)
                    load()
                  }}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-ink-600">
            No confirmed members yet. Confirm them on the{' '}
            <Link to="/members" className="font-medium text-primary-700 underline-offset-4 hover:underline">
              members page
            </Link>
            .
          </p>
        )}
      </Card>
      {recordingFor && crops.length > 0 && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-ink-900">
              Record for {recordingFor.name || 'this farmer'}
            </h2>
            <Button variant="ghost" onClick={() => setRecordingFor(null)}>
              Close
            </Button>
          </div>
          <div className="mt-3">
            <HarvestForm
              key={recordingFor.membership_id}
              crops={crops}
              submitLabel={`Record for ${recordingFor.name || 'this farmer'}`}
              onSubmit={async (harvest) => {
                await recordMemberHarvest(recordingFor.membership_id, harvest)
                load()
              }}
            />
          </div>
        </Card>
      )}
    </>
  )
}

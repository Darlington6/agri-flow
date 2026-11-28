import { useState } from 'react'
import { Button, Card } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { crops, farmerById } from '@/data'
import { farmerGroupById } from '@/data/cooperatives'
import { isAdminRole } from '@/lib/permissions'
import { formatKg, inPeriod, presetPeriod, totalsOf, type Period, type PeriodPreset } from '@/lib/harvests'
import { HarvestForm, HarvestList, HarvestTotals, PeriodPicker } from './Harvests'

const CROP_OPTIONS = crops.map((c) => ({ value: c.id, label: c.name }))

/**
 * Recorded harvests in the demo, as a real account sees them (/harvests):
 * a farmer's own, with the form to record one; a cooperative's members'
 * totals, each member's harvests, and recording for a member; everything
 * in the field agent's regions, or the whole network for admins.
 * Nothing leaves the browser.
 */
export function DemoRecordedHarvests() {
  const { session } = useSession()
  const { harvestRecords, recordHarvest, removeHarvest } = usePlatformData()
  const [preset, setPreset] = useState<PeriodPreset>('quarter')
  const [period, setPeriod] = useState<Period>(() => presetPeriod('quarter'))
  const [recordingFor, setRecordingFor] = useState<string | null>(null)
  if (!session) return null

  const role = session.role
  const group = session.cooperativeId ? farmerGroupById(session.cooperativeId) : undefined
  const inScope = harvestRecords.filter((h) => {
    if (role === 'Farmer') return h.farmerId === session.farmerId
    if (role === 'Cooperative') return group?.farmerIds.includes(h.farmerId) ?? false
    if (role === 'Field Agent') {
      const region = farmerById(h.farmerId)?.region
      return !!region && (session.agentRegions ?? []).includes(region)
    }
    return isAdminRole(role)
  })
  if (!['Farmer', 'Cooperative', 'Field Agent'].includes(role) && !isAdminRole(role)) return null

  const shown = inPeriod(inScope, period)
  const title =
    role === 'Farmer'
      ? 'Your recorded harvests'
      : role === 'Cooperative'
        ? `${group?.name ?? 'Cooperative'}: members’ harvests`
        : 'Recorded harvests'

  return (
    <Card>
      <h2 className="font-display text-sm font-semibold text-ink-900">{title}</h2>
      <p className="text-xs text-ink-600">
        Recorded by farmers, or by their cooperative for members without a phone. Quantities in kg, tonnes, bags or
        crates; totals in kg.
      </p>
      <div className="mt-4 flex flex-col gap-5">
        <PeriodPicker
          preset={preset}
          period={period}
          onChange={(p, next) => {
            setPreset(p)
            setPeriod(next)
          }}
        />
        <HarvestTotals totals={totalsOf(shown)} />

        {role === 'Cooperative' && group ? (
          <ul className="flex flex-col divide-y divide-ink-100">
            {group.farmerIds.map((id) => {
              const theirs = shown.filter((h) => h.farmerId === id)
              const name = farmerById(id)?.name ?? id
              const kg = theirs.reduce((sum, h) => sum + Number(h.quantity_kg), 0)
              return (
                <li key={id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-medium text-ink-900">
                      {name} <span className="font-normal text-ink-600">· {formatKg(kg)}</span>
                    </p>
                    <Button variant="outline" onClick={() => setRecordingFor(id)}>
                      Record for {name}
                    </Button>
                  </div>
                  <HarvestList
                    records={theirs}
                    canRemove={(h) => !h.recorded_by_farmer}
                    onRemove={async (h) => removeHarvest(h.id)}
                  />
                  {recordingFor === id && (
                    <div className="mt-3 rounded-xl border border-ink-200 p-4">
                      <HarvestForm
                        crops={CROP_OPTIONS}
                        submitLabel={`Record for ${name}`}
                        onSubmit={async (harvest) => recordHarvest(id, harvest, false)}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <HarvestList records={shown} onRemove={role === 'Farmer' ? async (h) => removeHarvest(h.id) : undefined} />
        )}

        {role === 'Farmer' && session.farmerId && (
          <div className="rounded-xl border border-ink-200 p-4">
            <h3 className="mb-3 font-display text-sm font-semibold text-ink-900">Record a harvest</h3>
            <HarvestForm
              crops={CROP_OPTIONS}
              onSubmit={async (harvest) => recordHarvest(session.farmerId!, harvest, true)}
            />
          </div>
        )}
      </div>
    </Card>
  )
}

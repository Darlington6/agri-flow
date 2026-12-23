import { Link } from 'react-router-dom'
import { Truck } from 'lucide-react'
import { Badge, Card } from '@/components/ui'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import { isActive, STATUS_LABEL, STATUS_TONE } from '@/lib/transport'

/** For staff: every transport job on the board, as it stands. Drivers book jobs themselves. */
export function DeliveryCoordination() {
  const { transportJobs } = usePlatformData()
  const jobs = [...transportJobs].sort(
    (a, b) => Number(isActive(b)) - Number(isActive(a)) || a.pickupOn.localeCompare(b.pickupOn),
  )

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Truck className="h-4 w-4 text-ink-600" aria-hidden />
        <h2 className="font-display text-sm font-semibold text-ink-700">Transport on the job board</h2>
      </div>
      <p className="mt-1 text-xs text-ink-600">
        Whoever hands produce over posts a job with a fee; delivery partners in the pickup region book it themselves,
        and the receiver confirms it arrived.
      </p>
      <ul className="mt-4 flex flex-col divide-y divide-ink-50">
        {jobs.map((j) => {
          const to = j.contractId ? `/contracts/${j.contractId}` : `/orders/${j.orderId}`
          return (
            <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <p className="text-sm font-medium text-ink-800">{j.load}</p>
                <p className="text-xs text-ink-500">
                  {j.fromPlace} → {j.toPlace || j.toRegion} · {formatDate(j.pickupOn)} ·{' '}
                  {formatMoneyFull(j.fee, j.currency)}
                  {j.partnerName ? ` · ${j.partnerName}` : ''}
                </p>
                <Link to={to} className="text-xs font-medium text-primary-700 hover:underline">
                  {j.contractId ?? j.orderId}
                </Link>
              </div>
              <Badge tone={STATUS_TONE[j.status]}>{STATUS_LABEL[j.status]}</Badge>
            </li>
          )
        })}
        {jobs.length === 0 && <p className="py-3 text-sm text-ink-500">No transport asked for yet.</p>}
      </ul>
    </Card>
  )
}

import { Link } from 'react-router-dom'
import { ChevronRight, Sprout } from 'lucide-react'
import { Card } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { canOffer, describeAmount, describeCrop, left } from '@/lib/contracts'
import { formatDate } from '@/lib/date'

/** What buyers are looking to buy that a farmer or cooperative could offer to supply. */
export function OpenOpportunities() {
  const { session } = useSession()
  const { contractPosts, supplyContracts } = usePlatformData()
  const opportunities = contractPosts
    .filter((p) => p.side === 'buy' && canOffer(p, session) && left(p, supplyContracts) > 0)
    .slice(0, 4)

  if (opportunities.length === 0) return null

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Sprout className="h-4 w-4 text-ink-600" aria-hidden />
        <h2 className="font-display text-sm font-semibold text-ink-700">Buyers looking to buy</h2>
      </div>
      <p className="mt-1 text-xs text-ink-600">Offer to supply part or all of it under contract.</p>

      <ul className="mt-4 flex flex-col divide-y divide-ink-50">
        {opportunities.map((p) => (
          <li key={p.id}>
            <Link
              to={`/contracts/posts/${p.id}`}
              className="flex items-center justify-between gap-3 py-3 hover:text-primary-700"
            >
              <span>
                <span className="block text-sm font-medium text-ink-800">
                  {describeCrop(p)} · {p.ownerName}
                </span>
                <span className="block text-xs text-ink-500">
                  {describeAmount(left(p, supplyContracts), p.unit)} still wanted · by {formatDate(p.deliverBy)}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

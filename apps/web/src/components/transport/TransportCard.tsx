import { useState, type FormEvent } from 'react'
import { Phone, Truck } from 'lucide-react'
import { Badge, Button, buttonClasses, Card, Field, inputClass } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import { MARKET_OPTIONS } from '@/lib/marketplaceDemo'
import {
  cancelJob,
  confirmArrived,
  isActive,
  phoneFor,
  rolesOf,
  STATUS_LABEL,
  STATUS_TONE,
  TransportError,
  type NewJob,
  type Route,
} from '@/lib/transport'
import type { DemoRegion, TransportJob } from '@/types'

const now = () => new Date().toISOString()
const today = () => new Date().toISOString().slice(0, 10)

/**
 * Transport for one contract or order: ask for it (whoever hands it over, or
 * the buyer), then follow the job: the driver and their number once booked,
 * and "It arrived" for the receiver.
 */
export function TransportCard({
  jobs,
  route,
  currency,
  canAsk,
  onRequest,
}: {
  /** The jobs asked for on this contract or order, newest first. */
  jobs: TransportJob[]
  /** Where it goes, filled in from the contract or order. */
  route: Route
  currency: string
  /** Whether the signed-in side may ask for transport now. */
  canAsk: boolean
  /** Builds the job (lib/transport.ts requestFor…); throws TransportError when it can't be asked for. */
  onRequest: (input: NewJob) => TransportJob
}) {
  const { addTransportJob } = usePlatformData()
  const [asking, setAsking] = useState(false)
  const active = jobs.find(isActive)
  const past = jobs.filter((j) => !isActive(j))

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink-900">
        <Truck className="h-4 w-4" aria-hidden />
        Transport
      </h2>
      {active ? (
        <ActiveJob job={active} />
      ) : asking ? (
        <AskForm
          route={route}
          currency={currency}
          onCancel={() => setAsking(false)}
          onSubmit={(input) => {
            addTransportJob(onRequest(input))
            setAsking(false)
          }}
        />
      ) : canAsk ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ink-600">
            Post a job for delivery partners serving {route.fromRegion || 'the pickup area'}. The first to book it takes
            it; you pay them the fee directly.
          </p>
          <Button size="sm" variant="outline" className="self-start" onClick={() => setAsking(true)}>
            Ask for transport
          </Button>
        </div>
      ) : (
        <p className="text-sm text-ink-600">No transport asked for.</p>
      )}
      {past.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-ink-100 pt-3 text-xs text-ink-500">
          {past.map((j) => (
            <li key={j.id}>
              {j.id}: {STATUS_LABEL[j.status].toLowerCase()}
              {j.partnerName ? `, ${j.partnerName}` : ''}, pickup {formatDate(j.pickupOn)}
              {j.cancelReason ? ` (“${j.cancelReason}”)` : ''}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function ActiveJob({ job }: { job: TransportJob }) {
  const { session } = useSession()
  const { updateTransportJob } = usePlatformData()
  const roles = rolesOf(job, session)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const driverPhone = job.status !== 'open' ? phoneFor(job.partnerId) : null

  function run(fn: () => TransportJob) {
    try {
      updateTransportJob(fn())
      setError(null)
    } catch (err) {
      if (err instanceof TransportError) setError(err.message)
      else throw err
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[job.status]}>{STATUS_LABEL[job.status]}</Badge>
        <span className="text-xs text-ink-500">{job.id}</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
        <dt className="text-ink-500">Pickup</dt>
        <dd className="text-ink-800">
          {formatDate(job.pickupOn)}, {job.fromPlace}
        </dd>
        <dt className="text-ink-500">To</dt>
        <dd className="text-ink-800">{job.toPlace || job.toRegion || 'Agree with the driver'}</dd>
        <dt className="text-ink-500">Fee</dt>
        <dd className="text-ink-800">{formatMoneyFull(job.fee, job.currency)}, paid to the driver</dd>
        {job.partnerName && (
          <>
            <dt className="text-ink-500">Driver</dt>
            <dd className="text-ink-800">{job.partnerName}</dd>
          </>
        )}
      </dl>
      {driverPhone && roles.length > 0 && (
        <a href={`tel:${driverPhone.replace(/\s/g, '')}`} className={`${buttonClasses('outline', 'sm')} self-start`}>
          <Phone className="h-4 w-4" aria-hidden />
          Call {job.partnerName} ({driverPhone})
        </a>
      )}
      {roles.includes('receiver') && (job.status === 'picked-up' || job.status === 'delivered') && (
        <Button size="sm" className="self-start" onClick={() => run(() => confirmArrived(job, now()))}>
          It arrived
        </Button>
      )}
      {roles.includes('requester') &&
        (job.status === 'open' || job.status === 'booked') &&
        (cancelling ? (
          <div className="flex flex-col gap-2 rounded-xl bg-status-risk-bg p-3" role="alert">
            <Field
              label={job.status === 'booked' ? 'Cancel it? Say why, for the driver' : 'Cancel it? Say why (optional)'}
            >
              <textarea
                rows={2}
                maxLength={300}
                className={inputClass}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => run(() => cancelJob(job, reason))}>
                Cancel the job
              </Button>
              <Button size="sm" variant="outline" onClick={() => setCancelling(false)}>
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="ghost" className="self-start" onClick={() => setCancelling(true)}>
            Cancel the job
          </Button>
        ))}
      {error && (
        <p role="alert" className="text-sm text-status-risk-text">
          {error}
        </p>
      )}
    </div>
  )
}

function AskForm({
  route,
  currency,
  onSubmit,
  onCancel,
}: {
  route: Route
  currency: string
  onSubmit: (input: NewJob) => void
  onCancel: () => void
}) {
  const [pickupOn, setPickupOn] = useState('')
  const [fee, setFee] = useState('')
  const [fromRegion, setFromRegion] = useState<DemoRegion | ''>(route.fromRegion)
  const [fromPlace, setFromPlace] = useState(route.fromPlace)
  const [toPlace, setToPlace] = useState(route.toPlace)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const regions = MARKET_OPTIONS.regions?.map((r) => r.name) ?? []

  function submit(e: FormEvent) {
    e.preventDefault()
    try {
      onSubmit({
        id: `TJ-${Date.now().toString().slice(-5)}`,
        pickupOn,
        fee: Number(fee),
        fromRegion,
        fromPlace,
        toPlace,
        note,
        now: now(),
      })
    } catch (err) {
      if (err instanceof TransportError) setError(err.message)
      else throw err
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pickup day">
          <input
            type="date"
            required
            min={today()}
            className={inputClass}
            value={pickupOn}
            onChange={(e) => setPickupOn(e.target.value)}
          />
        </Field>
        <Field label={`Fee for the driver (${currency})`}>
          <input
            type="number"
            inputMode="numeric"
            required
            min="1"
            step="any"
            className={inputClass}
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pickup province">
          <select
            required
            className={inputClass}
            value={fromRegion}
            onChange={(e) => setFromRegion(e.target.value as DemoRegion)}
          >
            <option value="">Choose</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pickup place">
          <input
            required
            maxLength={150}
            className={inputClass}
            value={fromPlace}
            onChange={(e) => setFromPlace(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Deliver to">
        <input
          maxLength={150}
          className={inputClass}
          placeholder="Where it goes"
          value={toPlace}
          onChange={(e) => setToPlace(e.target.value)}
        />
      </Field>
      <Field label="For the driver (optional)">
        <textarea
          rows={2}
          maxLength={500}
          className={inputClass}
          placeholder="How much this run, how it's packed, a covered truck…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <p className="text-xs text-ink-500">
        Once a driver books, you each see the other’s number. They can give it back up to a week before pickup.
      </p>
      {error && (
        <p role="alert" className="text-sm text-status-risk-text">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Post the job
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Back
        </Button>
      </div>
    </form>
  )
}

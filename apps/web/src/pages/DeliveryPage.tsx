import { useState } from 'react'
import { CheckCircle2, MapPin, Phone, Star, Truck } from 'lucide-react'
import { Badge, Button, buttonClasses, Card, EmptyState, PageHeader, StatCard } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import { formatServiceAreas } from '@/lib/places'
import {
  board,
  bookJob,
  canRelease,
  markDelivered,
  markPickedUp,
  partnerOf,
  phoneFor,
  releaseDeadline,
  releaseJob,
  RELEASE_NOTICE_DAYS,
  STATUS_LABEL,
  STATUS_TONE,
  TransportError,
} from '@/lib/transport'
import type { TransportJob } from '@/types'

const now = () => new Date().toISOString()
const today = () => new Date().toISOString().slice(0, 10)

export function DeliveryPage() {
  const { session } = useSession()
  const { transportJobs } = usePlatformData()
  const partner = partnerOf(session)

  if (!partner) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Job Board" subtitle="No delivery partner profile found for this session." />
      </div>
    )
  }

  const open = board(session, transportJobs, today())
  const mine = transportJobs.filter((j) => j.partnerId === partner.id)
  const active = mine
    .filter((j) => j.status === 'booked' || j.status === 'picked-up' || j.status === 'delivered')
    .sort((a, b) => a.pickupOn.localeCompare(b.pickupOn))
  const done = mine.filter((j) => j.status === 'confirmed')
  const earned = done.reduce((t, j) => t + j.fee, 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Job Board"
        subtitle={`Signed in as ${partner.name}. Book any open job in your regions: the first to book gets it. The fee is paid to you directly.`}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open for you" value={String(open.length)} icon={Truck} hint="Picked up in your regions" />
        <StatCard label="Your jobs on the go" value={String(active.length)} icon={CheckCircle2} />
        <StatCard label="Delivered" value={String(done.length)} icon={CheckCircle2} hint="Confirmed by the receiver" />
        <StatCard label="Fees earned" value={formatMoneyFull(earned)} icon={Star} hint="From delivered jobs" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <section className="flex flex-col gap-3" aria-labelledby="your-jobs">
            <h2 id="your-jobs" className="font-display text-sm font-semibold text-ink-900">
              Your jobs
            </h2>
            {active.length ? (
              <ul className="flex flex-col gap-3">
                {active.map((j) => (
                  <li key={j.id}>
                    <MyJob job={j} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-500">Nothing booked right now.</p>
            )}
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="open-jobs">
            <h2 id="open-jobs" className="font-display text-sm font-semibold text-ink-900">
              Open jobs
            </h2>
            {open.length ? (
              <ul className="flex flex-col gap-3">
                {open.map((j) => (
                  <li key={j.id}>
                    <OpenJob job={j} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Truck}
                title="No open jobs in your regions"
                description="New jobs show up here as soon as farmers, cooperatives and buyers post them."
              />
            )}
          </section>
        </div>

        <Card className="h-fit">
          <h2 className="font-display text-sm font-semibold text-ink-700">Your profile</h2>
          <p className="mt-3 font-display text-base font-semibold text-ink-900">{partner.name}</p>
          <p className="text-xs text-ink-600">
            {partner.type} · {partner.vehicle.label}
          </p>
          <div className="mt-3 flex items-center gap-1.5 text-sm text-ink-700">
            <Star className="h-4 w-4 fill-current text-status-warn" aria-hidden />
            {partner.rating.toFixed(1)} rating
            <span className="text-xs text-ink-500">· DEMO metric</span>
          </div>
          <div className="mt-3 flex items-start gap-1.5 text-sm text-ink-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" aria-hidden />
            <span>{formatServiceAreas(partner.serviceAreas)}</span>
          </div>
          <p className="mt-4 border-t border-ink-100 pt-3 text-xs text-ink-500">
            You can give a job back within 30 minutes of booking it, or up to {RELEASE_NOTICE_DAYS} days before pickup.
            Closer than that, call whoever asked for it.
          </p>
        </Card>
      </div>
    </div>
  )
}

function useRun() {
  const { updateTransportJob } = usePlatformData()
  const [error, setError] = useState<string | null>(null)
  return {
    error,
    run(fn: () => TransportJob) {
      try {
        updateTransportJob(fn())
        setError(null)
      } catch (err) {
        if (err instanceof TransportError) setError(err.message)
        else throw err
      }
    },
  }
}

function JobLines({ job }: { job: TransportJob }) {
  return (
    <>
      <p className="font-medium text-ink-900">{job.load}</p>
      <p className="text-sm text-ink-700">
        {job.fromPlace} → {job.toPlace || job.toRegion}
      </p>
      <p className="text-sm text-ink-600">
        Pickup {formatDate(job.pickupOn)} · fee{' '}
        <span className="font-medium text-ink-800">{formatMoneyFull(job.fee, job.currency)}</span>
      </p>
      {job.note && <p className="text-sm text-ink-600">“{job.note}”</p>}
    </>
  )
}

function OpenJob({ job }: { job: TransportJob }) {
  const { session } = useSession()
  const { run, error } = useRun()
  return (
    <Card className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{job.fromRegion}</Badge>
        <span className="text-xs text-ink-500">
          {job.id} · for {job.requesterName}
        </span>
      </div>
      <JobLines job={job} />
      {error && (
        <p role="alert" className="text-sm text-status-risk-text">
          {error}
        </p>
      )}
      <Button size="sm" className="mt-2 self-start" onClick={() => run(() => bookJob(job, session, now()))}>
        Book this job
      </Button>
    </Card>
  )
}

function MyJob({ job }: { job: TransportJob }) {
  const { run, error } = useRun()
  const [releasing, setReleasing] = useState(false)
  const requesterPhone = phoneFor(job.requesterId)
  const receiverPhone = job.receiverId !== job.requesterId ? phoneFor(job.receiverId) : null
  const releasable = canRelease(job, now())

  return (
    <Card className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[job.status]}>{STATUS_LABEL[job.status]}</Badge>
        <span className="text-xs text-ink-500">
          {job.id} · for {job.requesterName}
        </span>
      </div>
      <JobLines job={job} />
      <div className="mt-2 flex flex-wrap gap-2">
        {requesterPhone && (
          <a href={`tel:${requesterPhone.replace(/\s/g, '')}`} className={buttonClasses('outline', 'sm')}>
            <Phone className="h-4 w-4" aria-hidden />
            Call {job.requesterName}
          </a>
        )}
        {receiverPhone && (
          <a href={`tel:${receiverPhone.replace(/\s/g, '')}`} className={buttonClasses('outline', 'sm')}>
            <Phone className="h-4 w-4" aria-hidden />
            Call {job.receiverName}
          </a>
        )}
      </div>
      <div className="mt-1 flex flex-wrap gap-2">
        {job.status === 'booked' && (
          <Button size="sm" onClick={() => run(() => markPickedUp(job, now()))}>
            Picked up
          </Button>
        )}
        {job.status === 'picked-up' && (
          <Button size="sm" onClick={() => run(() => markDelivered(job, now()))}>
            Delivered
          </Button>
        )}
        {job.status === 'booked' && !releasing && (
          <Button size="sm" variant="ghost" onClick={() => setReleasing(true)}>
            Give it back
          </Button>
        )}
      </div>
      {job.status === 'delivered' && (
        <p className="text-sm text-ink-600">Waiting for {job.receiverName} to confirm it arrived.</p>
      )}
      {releasing && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl bg-status-risk-bg p-3" role="alert">
          <p className="text-sm text-ink-800">
            {releasable
              ? `Give this job back? It goes back on the board for another driver.`
              : `It’s too close to the pickup to give it back (the last day was ${formatDate(releaseDeadline(job))}). Call ${job.requesterName} to sort it out.`}
          </p>
          <div className="flex gap-2">
            {releasable && (
              <Button size="sm" onClick={() => run(() => releaseJob(job, now()))}>
                Give it back
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setReleasing(false)}>
              {releasable ? 'Keep it' : 'OK'}
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-status-risk-text">
          {error}
        </p>
      )}
    </Card>
  )
}

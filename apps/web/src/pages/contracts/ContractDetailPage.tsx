import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Circle, FileSignature, MessageSquare, Phone, Sparkles } from 'lucide-react'
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  Field,
  inputClass,
  ProgressBar,
  RiskBadge,
} from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { POST_FOR_OLD_CONTRACT } from '@/data/supplyContracts'
import { TransportCard } from '@/components/transport/TransportCard'
import { contractRoute, requestForContract } from '@/lib/transport'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import {
  acceptOffer,
  cancelContract,
  canSeeAllContracts,
  confirmPayment,
  ContractError,
  contractValue,
  declineOffer,
  delivered,
  deliveryAmount,
  describeAmount,
  describeCrop,
  describePrice,
  EVENT_TEXT,
  gradeLabel,
  markDeliveryPaid,
  membersOf,
  PAYMENT_METHODS,
  phoneOf,
  posterOf,
  receiveDelivery,
  received,
  recordDelivery,
  sendContractMessage,
  setShares,
  sideOf,
  signContract,
  STATUS_LABEL,
  STATUS_TONE,
  UNITS,
  withdrawOffer,
  type Viewer,
} from '@/lib/contracts'
import type { ContractDelivery, ContractPayment, ContractSide, SupplyContract, SupplyEvent } from '@/types'

const now = () => new Date().toISOString()
const today = () => new Date().toISOString().slice(0, 10)

export function ContractDetailPage() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const { supplyContracts } = usePlatformData()
  const contract = supplyContracts.find((c) => c.id === id)

  // The earlier demo's contract that is now a post.
  if (!contract && POST_FOR_OLD_CONTRACT[id])
    return <Navigate to={`/contracts/posts/${POST_FOR_OLD_CONTRACT[id]}`} replace />

  const viewer = contract ? sideOf(contract, session) : null
  const visible = contract && (viewer !== null || canSeeAllContracts(session))

  return (
    <div className="flex flex-col gap-6">
      <Link to="/contracts" className={`${buttonClasses('ghost', 'md')} self-start`}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Contracts
      </Link>
      {contract && visible ? (
        <Contract contract={contract} viewer={viewer} />
      ) : (
        <EmptyState
          icon={FileSignature}
          title="This contract isn’t here"
          description="Only its buyer, its supplier and the cooperative’s members can see a contract."
        />
      )}
    </div>
  )
}

function useRun() {
  const { updateSupplyContract } = usePlatformData()
  const [error, setError] = useState<string | null>(null)
  function run(fn: () => SupplyContract): boolean {
    try {
      updateSupplyContract(fn())
      setError(null)
      return true
    } catch (err) {
      if (err instanceof ContractError) {
        setError(err.message)
        return false
      }
      throw err
    }
  }
  return { run, error }
}

function Contract({ contract: c, viewer }: { contract: SupplyContract; viewer: Viewer | null }) {
  const { session } = useSession()
  const { contracts: earlier } = usePlatformData()
  const side: ContractSide | null = viewer === 'buyer' || viewer === 'supplier' ? viewer : null
  const other: ContractSide | null = side === 'buyer' ? 'supplier' : side === 'supplier' ? 'buyer' : null
  const otherName = other === 'buyer' ? c.buyerName : c.supplierName
  const phone = other && c.status !== 'offered' && c.status !== 'declined' ? phoneOf(c, other) : null
  const myShare = viewer === 'member' ? c.shares.find((s) => s.farmerId === session?.farmerId) : undefined
  const { transportJobs } = usePlatformData()
  const jobs = transportJobs.filter((j) => j.contractId === c.id)
  // The earlier demo's risk and AI note, for contracts carried over from it.
  const demo = earlier.find((e) => e.id === c.id)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
            <span className="text-xs text-ink-500">Contract {c.id}</span>
            {demo && <RiskBadge level={demo.riskLevel} />}
          </div>
          <h1 className="font-display text-xl font-semibold text-ink-900 sm:text-2xl">
            {describeAmount(c.quantity, c.unit)} of {describeCrop(c).toLowerCase()}
          </h1>
          <p className="text-sm text-ink-600">
            {c.supplierName} to {c.buyerName}
            {c.postId && (
              <>
                {' · '}
                <Link to={`/contracts/posts/${c.postId}`} className="hover:underline">
                  from {c.offeredBy === 'supplier' ? 'the buyer’s' : 'the seller’s'} post
                </Link>
              </>
            )}
          </p>
        </div>

        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-500">Buyer</dt>
            <dd className="text-ink-800">{c.buyerName}</dd>
            <dt className="text-ink-500">Supplier</dt>
            <dd className="text-ink-800">
              {c.supplierName} <span className="text-ink-500">({c.supplierKind})</span>
            </dd>
            <dt className="text-ink-500">Grade</dt>
            <dd className="text-ink-800">{gradeLabel(c.grade)}</dd>
            <dt className="text-ink-500">Price</dt>
            <dd className="text-ink-800">{describePrice(c)}</dd>
            <dt className="text-ink-500">Worth</dt>
            <dd className="font-semibold text-ink-900">{formatMoneyFull(contractValue(c), c.currency)}</dd>
            <dt className="text-ink-500">Delivered by</dt>
            <dd className="text-ink-800">{formatDate(c.deliverBy)}</dd>
            <dt className="text-ink-500">Deliver to</dt>
            <dd className="text-ink-800">{c.deliveryPlace}</dd>
            <dt className="text-ink-500">Signed</dt>
            <dd className="text-ink-800">
              <Signature name={c.buyerName} at={c.buyerSignedAt} />
              <Signature name={c.supplierName} at={c.supplierSignedAt} />
            </dd>
          </dl>
          {myShare && (
            <p className="mt-3 rounded-xl bg-primary-50 p-3 text-sm text-primary-900">
              Your share: <span className="font-semibold">{describeAmount(myShare.quantity, c.unit)}</span>. Your
              cooperative handles the contract; talk to them about your part.
            </p>
          )}
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, '')}`} className={`${buttonClasses('outline', 'sm')} mt-4`}>
              <Phone className="h-4 w-4" aria-hidden />
              Call {otherName} ({phone})
            </a>
          )}
        </Card>

        <Actions contract={c} viewer={viewer} />

        {(c.status === 'active' || c.status === 'completed') && <Deliveries contract={c} side={side} />}

        {(c.status === 'active' || jobs.length > 0) && (side || viewer === null) && (
          <TransportCard
            jobs={jobs}
            route={contractRoute(c)}
            currency={c.currency}
            canAsk={side !== null && c.status === 'active'}
            onRequest={(input) => requestForContract(session, c, transportJobs, input)}
          />
        )}

        {c.supplierKind === 'cooperative' &&
          (c.status === 'signing' || c.status === 'active') &&
          side === 'supplier' && <Shares contract={c} />}
        {c.shares.length > 0 && side !== 'supplier' && viewer !== 'member' && (
          <Card>
            <h2 className="font-display text-sm font-semibold text-ink-900">Who in the cooperative supplies it</h2>
            <ul className="mt-3 flex flex-col gap-1 text-sm text-ink-700">
              {c.shares.map((s) => (
                <li key={s.farmerId}>
                  {s.farmerName}: {describeAmount(s.quantity, c.unit)}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <div className="flex flex-col gap-6">
        <Timeline contract={c} side={side} />
        {demo?.aiAssessment && (
          <Card tone="dark">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                <Sparkles className="h-4 w-4" aria-hidden />
              </span>
              <h2 className="font-display text-sm font-semibold text-white">AI assessment</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-white/80">{demo.aiAssessment}</p>
          </Card>
        )}
      </div>
    </div>
  )
}

function Signature({ name, at }: { name: string; at?: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {at ? (
        <CheckCircle2 className="h-4 w-4 text-status-good-text" aria-hidden />
      ) : (
        <Circle className="h-4 w-4 text-ink-400" aria-hidden />
      )}
      {name}: {at ? formatDate(at.slice(0, 10)) : 'not yet'}
    </span>
  )
}

function Actions({ contract: c, viewer }: { contract: SupplyContract; viewer: Viewer | null }) {
  const { contractPosts, supplyContracts } = usePlatformData()
  const { run, error } = useRun()
  const [agree, setAgree] = useState(false)
  const side = viewer === 'buyer' || viewer === 'supplier' ? viewer : null
  const poster = posterOf(c)
  const posterName = poster === 'buyer' ? c.buyerName : c.supplierName
  const offererName = c.offeredBy === 'buyer' ? c.buyerName : c.supplierName
  const post = contractPosts.find((p) => p.id === c.postId)

  if (viewer === null) {
    return <Note>You’re seeing this contract as AgriFlow staff. Only the buyer and the supplier can change it.</Note>
  }
  if (viewer === 'member') return null
  if (c.status === 'completed')
    return <Note tone="good">Everything delivered, received and paid. This contract is complete.</Note>
  if (c.status === 'declined') return <Note>{posterName} declined this offer.</Note>
  if (c.status === 'withdrawn') return <Note>{offererName} withdrew this offer.</Note>
  if (c.status === 'cancelled') return <Note>This contract was cancelled. The timeline says why.</Note>

  const agreeBox = (
    <label className="flex items-start gap-2 text-sm text-ink-700">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I
      agree to these terms, and to deliver or pay as they say.
    </label>
  )
  const err = error && (
    <p role="alert" className="text-sm text-status-risk-text">
      {error}
    </p>
  )

  if (c.status === 'offered') {
    return side === poster ? (
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-ink-700">
          {offererName} offers {describeAmount(c.quantity, c.unit)} at {describePrice(c)}. Accepting signs it for you;
          then {offererName} signs to start it.
        </p>
        {agreeBox}
        {err}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!agree} onClick={() => run(() => acceptOffer(c, post, supplyContracts, now()))}>
            Accept and sign
          </Button>
          <Button size="sm" variant="ghost" onClick={() => run(() => declineOffer(c, now()))}>
            Decline
          </Button>
        </div>
      </Card>
    ) : (
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-ink-700">Waiting for {posterName} to accept or decline your offer.</p>
        <Button size="sm" variant="ghost" className="self-start" onClick={() => run(() => withdrawOffer(c, now()))}>
          Withdraw the offer
        </Button>
      </Card>
    )
  }

  if (c.status === 'signing') {
    return side === c.offeredBy ? (
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-ink-700">{posterName} accepted and signed. Sign to start the contract.</p>
        {agreeBox}
        {err}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!agree} onClick={() => run(() => signContract(c, now()))}>
            Sign the contract
          </Button>
          <Button size="sm" variant="ghost" onClick={() => run(() => withdrawOffer(c, now()))}>
            Withdraw instead
          </Button>
        </div>
      </Card>
    ) : (
      <Note>You’ve signed. Waiting for {offererName} to sign too.</Note>
    )
  }

  // Active.
  return (
    <div className="flex flex-col gap-3">
      {side === 'supplier' && <DeliverForm contract={c} />}
      {side === 'buyer' && (
        <Note>
          {c.supplierName} records each delivery. Confirm it arrived, then mark it paid by mobile money, bank or cash.
          AgriFlow doesn’t move money yet.
        </Note>
      )}
      {c.deliveries.length === 0 && side && <CancelForm contract={c} side={side} />}
    </div>
  )
}

function DeliverForm({ contract: c }: { contract: SupplyContract }) {
  const { run, error } = useRun()
  const remaining = Math.round((c.quantity - delivered(c)) * 1000) / 1000
  const [quantity, setQuantity] = useState(String(remaining))
  const [on, setOn] = useState(today())
  const [note, setNote] = useState('')
  if (remaining <= 0) return null

  function submit(e: FormEvent) {
    e.preventDefault()
    if (run(() => recordDelivery(c, { quantity: Number(quantity), deliveredOn: on, note }, now()))) setNote('')
  }

  return (
    <Card>
      <h2 className="font-display text-sm font-semibold text-ink-900">Record a delivery</h2>
      <p className="mt-1 text-sm text-ink-600">{describeAmount(remaining, c.unit)} still to deliver.</p>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`How much (${UNITS.find((u) => u.value === c.unit)!.label.toLowerCase()})`}>
            <input
              type="number"
              inputMode="decimal"
              required
              min="0.01"
              step="any"
              className={inputClass}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
          <Field label="Delivered on">
            <input type="date" required className={inputClass} value={on} onChange={(e) => setOn(e.target.value)} />
          </Field>
        </div>
        <Field label="Note (optional)">
          <input maxLength={300} className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-status-risk-text">
            {error}
          </p>
        )}
        <Button type="submit" size="sm" className="self-start">
          Record delivery
        </Button>
      </form>
    </Card>
  )
}

function CancelForm({ contract: c, side }: { contract: SupplyContract; side: ContractSide }) {
  const { run, error } = useRun()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  if (!open) {
    return (
      <Button size="sm" variant="ghost" className="self-start" onClick={() => setOpen(true)}>
        Cancel the contract
      </Button>
    )
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-status-risk-bg p-3" role="alert">
      <Field label="Cancel before anything is delivered? Say why (the other side sees this)">
        <textarea
          rows={2}
          maxLength={500}
          className={inputClass}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      {error && <p className="text-sm text-status-risk-text">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => run(() => cancelContract(c, side, now(), reason))}>
          Cancel it
        </Button>
        <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
          Keep it
        </Button>
      </div>
    </div>
  )
}

function Deliveries({ contract: c, side }: { contract: SupplyContract; side: ContractSide | null }) {
  const got = received(c)
  return (
    <Card>
      <h2 className="font-display text-sm font-semibold text-ink-900">Deliveries and payments</h2>
      <div className="mt-2 flex items-center gap-3 text-sm text-ink-700">
        <ProgressBar value={(got / c.quantity) * 100} className="max-w-48" />
        {describeAmount(got, c.unit)} of {describeAmount(c.quantity, c.unit)} received
      </div>
      {c.deliveries.length === 0 ? (
        <p className="mt-3 text-sm text-ink-600">Nothing delivered yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-ink-100">
          {c.deliveries.map((d) => (
            <DeliveryRow key={d.id} contract={c} delivery={d} side={side} />
          ))}
        </ul>
      )}
    </Card>
  )
}

function DeliveryRow({
  contract: c,
  delivery: d,
  side,
}: {
  contract: SupplyContract
  delivery: ContractDelivery
  side: ContractSide | null
}) {
  const { run, error } = useRun()
  const [method, setMethod] = useState<ContractPayment>('mobile-money')
  const paidAs = d.paid && PAYMENT_METHODS.find((m) => m.value === d.paid!.method)!.label.toLowerCase()
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink-900">
          {describeAmount(d.quantity, c.unit)} on {formatDate(d.deliveredOn)}
        </p>
        <p className="text-sm text-ink-700">{formatMoneyFull(deliveryAmount(c, d), c.currency)}</p>
      </div>
      {d.note && <p className="text-sm text-ink-600">{d.note}</p>}
      <ul className="flex flex-col gap-2">
        <Check done={!!d.receivedAt} label={d.receivedAt ? 'Received' : 'Not confirmed as received yet'}>
          {side === 'buyer' && (
            <Button size="sm" variant="outline" onClick={() => run(() => receiveDelivery(c, d.id, now()))}>
              It arrived
            </Button>
          )}
        </Check>
        <Check done={!!d.paid} label={d.paid ? `Paid by ${paidAs}, ${formatDate(d.paid.on)}` : 'Not paid yet'}>
          {side === 'buyer' && (
            <span className="flex flex-wrap items-center gap-2">
              <select
                aria-label="How you paid"
                className={`${inputClass} w-auto`}
                value={method}
                onChange={(e) => setMethod(e.target.value as ContractPayment)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <Button size="sm" variant="outline" onClick={() => run(() => markDeliveryPaid(c, d.id, method, now()))}>
                Mark paid
              </Button>
            </span>
          )}
        </Check>
        {d.paid && (
          <Check
            done={!!d.paymentConfirmedAt}
            label={d.paymentConfirmedAt ? `${c.supplierName} confirmed the payment` : 'Payment not confirmed yet'}
          >
            {side === 'supplier' && (
              <Button size="sm" variant="outline" onClick={() => run(() => confirmPayment(c, d.id, now()))}>
                Payment received
              </Button>
            )}
          </Check>
        )}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-status-risk-text">
          {error}
        </p>
      )}
    </li>
  )
}

function Shares({ contract: c }: { contract: SupplyContract }) {
  const { run, error } = useRun()
  const members = membersOf(c)
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(c.shares.map((s) => [s.farmerId, String(s.quantity)])),
  )
  const total = Math.round(members.reduce((t, m) => t + (Number(amounts[m.farmerId]) || 0), 0) * 1000) / 1000

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() =>
      setShares(
        c,
        members.map((m) => ({ farmerId: m.farmerId, quantity: Number(amounts[m.farmerId]) || 0 })),
        now(),
      ),
    )
  }

  return (
    <Card>
      <h2 className="font-display text-sm font-semibold text-ink-900">Members’ shares</h2>
      <p className="mt-1 text-sm text-ink-600">
        Who among your members supplies how much. Each member sees their own share.
      </p>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
        <ul className="flex flex-col gap-2">
          {members.map((m) => (
            <li key={m.farmerId} className="flex items-center justify-between gap-3">
              <label htmlFor={`share-${m.farmerId}`} className="text-sm text-ink-800">
                {m.name}
              </label>
              <input
                id={`share-${m.farmerId}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                className={`${inputClass} w-28`}
                value={amounts[m.farmerId] ?? ''}
                onChange={(e) => setAmounts((a) => ({ ...a, [m.farmerId]: e.target.value }))}
              />
            </li>
          ))}
        </ul>
        <p className={`text-sm ${total > c.quantity ? 'text-status-risk-text' : 'text-ink-700'}`}>
          {describeAmount(total, c.unit)} of {describeAmount(c.quantity, c.unit)} shared out
        </p>
        {error && (
          <p role="alert" className="text-sm text-status-risk-text">
            {error}
          </p>
        )}
        <Button type="submit" size="sm" variant="outline" className="self-start">
          Save shares
        </Button>
      </form>
    </Card>
  )
}

function Check({ done, label, children }: { done: boolean; label: string; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className={`flex items-center gap-2 text-sm ${done ? 'text-status-good-text' : 'text-ink-700'}`}>
        {done ? (
          <CheckCircle2 className="h-4 w-4" aria-hidden />
        ) : (
          <Circle className="h-4 w-4 text-ink-400" aria-hidden />
        )}
        {label}
      </span>
      {!done && children}
    </li>
  )
}

function Note({ children, tone }: { children: ReactNode; tone?: 'good' }) {
  return (
    <p
      className={`rounded-xl p-3 text-sm ${tone === 'good' ? 'bg-status-good-bg text-status-good-text' : 'bg-ink-100 text-ink-700'}`}
    >
      {children}
    </p>
  )
}

function Timeline({ contract: c, side }: { contract: SupplyContract; side: ContractSide | null }) {
  const { run } = useRun()
  const [text, setText] = useState('')

  function send(e: FormEvent) {
    e.preventDefault()
    if (!side || !text.trim()) return
    if (run(() => sendContractMessage(c, side, text, now()))) setText('')
  }

  return (
    <Card className="flex h-fit flex-col gap-4">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink-900">
        <MessageSquare className="h-4 w-4" aria-hidden />
        Timeline and messages
      </h2>
      <ol className="flex flex-col gap-3">
        {c.events.map((e) => (
          <TimelineItem key={e.id} event={e} mine={e.by === side} />
        ))}
      </ol>
      {side && (
        <form onSubmit={send} className="flex flex-col gap-2 border-t border-ink-100 pt-4">
          <Field label={`Message ${side === 'buyer' ? c.supplierName : c.buyerName}`}>
            <textarea
              className={inputClass}
              rows={2}
              maxLength={500}
              placeholder="When the next delivery leaves, where to meet…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <Button type="submit" size="sm" variant="outline" className="self-end" disabled={!text.trim()}>
            Send
          </Button>
        </form>
      )}
    </Card>
  )
}

function TimelineItem({ event, mine }: { event: SupplyEvent; mine: boolean }) {
  const when = `${formatDate(event.at.slice(0, 10))}, ${new Date(event.at).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })}`
  if (event.kind === 'message') {
    return (
      <li className={`flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
        <p
          className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-line ${
            mine ? 'bg-primary-50 text-primary-900' : 'bg-ink-100 text-ink-800'
          }`}
        >
          {event.text}
        </p>
        <p className="text-xs text-ink-500">
          {mine ? 'You' : event.name} · {when}
        </p>
      </li>
    )
  }
  return (
    <li className="flex flex-col gap-1 border-l-2 border-ink-200 pl-3">
      <p className="text-sm text-ink-700">
        <span className="font-medium text-ink-900">{mine ? 'You' : event.name}</span> {EVENT_TEXT[event.kind]}
      </p>
      {event.text && <p className="text-sm text-ink-600">“{event.text}”</p>}
      <p className="text-xs text-ink-500">{when}</p>
    </li>
  )
}

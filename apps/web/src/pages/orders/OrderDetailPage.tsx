import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Circle, MessageSquare, ShoppingBasket } from 'lucide-react'
import { Badge, Button, buttonClasses, Card, EmptyState, Field, inputClass } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import { UNITS } from '@/lib/marketplace'
import {
  acceptOrder,
  acceptProblem,
  cancelOrder,
  counterOrder,
  declineOrder,
  describeTerms,
  describeTotal,
  EVENT_TEXT,
  HANDOVERS,
  markHandedOver,
  markPaid,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_METHODS,
  sendOrderMessage,
  sideOf,
} from '@/lib/orders'
import { TransportCard } from '@/components/transport/TransportCard'
import { orderRoute, requestForOrder } from '@/lib/transport'
import type { MarketOrder, OrderEvent, OrderSide, OrderPayment } from '@/types'

const now = () => new Date().toISOString()

export function OrderDetailPage() {
  const { id } = useParams()
  const { orders } = usePlatformData()
  const order = orders.find((o) => o.id === id)

  return (
    <div className="flex flex-col gap-6">
      <Link to="/orders" className={`${buttonClasses('ghost', 'md')} self-start`}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Orders
      </Link>
      {order ? (
        <Order order={order} />
      ) : (
        <EmptyState
          icon={ShoppingBasket}
          title="This order isn’t here"
          description="Have a look at your other orders."
        />
      )}
    </div>
  )
}

function Order({ order }: { order: MarketOrder }) {
  const { session } = useSession()
  const { listings, transportJobs } = usePlatformData()
  const side = sideOf(order, session)
  const listing = listings.find((l) => l.id === order.listingId)
  const handover = HANDOVERS.find((h) => h.value === order.handover)!
  const jobs = transportJobs.filter((j) => j.orderId === order.id)
  const canAskTransport = side !== null && order.status === 'Accepted' && !order.handedOver

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={ORDER_STATUS_TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>
            <span className="text-xs text-ink-500">Order {order.id}</span>
          </div>
          <h1 className="font-display text-xl font-semibold text-ink-900 sm:text-2xl">
            {listing ? (
              <Link to={`/marketplace/${listing.id}`} className="hover:underline">
                {order.listingTitle}
              </Link>
            ) : (
              order.listingTitle
            )}
          </h1>
        </div>

        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-500">Seller</dt>
            <dd className="text-ink-800">{order.sellerName}</dd>
            <dt className="text-ink-500">Buyer</dt>
            <dd className="text-ink-800">{order.buyerName}</dd>
            <dt className="text-ink-500">
              {order.status === 'Placed' || order.status === 'Countered' ? 'Asked for' : 'Agreed'}
            </dt>
            <dd className="text-ink-800">{describeTerms(order, order)}</dd>
            <dt className="text-ink-500">Total</dt>
            <dd className="font-semibold text-ink-900">{describeTotal(order)}</dd>
            <dt className="text-ink-500">Handover</dt>
            <dd className="text-ink-800">
              {order.handover === 'collect' ? 'The buyer collects' : 'The seller delivers'}
              {order.handoverOn && `, ${formatDate(order.handoverOn)}`}
            </dd>
            <dt className="text-ink-500">Payment</dt>
            <dd className="text-ink-800">
              {order.paid
                ? `Received, ${PAYMENT_METHODS.find((m) => m.value === order.paid!.method)!.label.toLowerCase()}, ${formatDate(order.paid.on)}`
                : 'Cash or mobile money, straight to the seller'}
            </dd>
          </dl>
          <p className="mt-3 text-xs text-ink-500">{handover.hint}</p>
        </Card>

        {order.status === 'Countered' && order.counter && (
          <Card className="border-status-warn-text/30">
            <p className="text-xs font-medium text-ink-500">{order.sellerName}’s counter-offer</p>
            <p className="mt-1 text-sm text-ink-800">{describeTerms(order, order.counter)}</p>
            <p className="mt-1 font-semibold text-ink-900">{describeTotal({ ...order, ...order.counter })}</p>
          </Card>
        )}

        <Actions order={order} side={side} />

        {order.handover === 'deliver' && (canAskTransport || jobs.length > 0) && (
          <TransportCard
            jobs={jobs}
            route={orderRoute(order, listing)}
            currency={order.currency}
            canAsk={canAskTransport}
            onRequest={(input) => requestForOrder(session, order, listing, transportJobs, input)}
          />
        )}
      </div>

      <Timeline order={order} side={side} />
    </div>
  )
}

function Actions({ order, side }: { order: MarketOrder; side: OrderSide | null }) {
  const { listings, updateOrder } = usePlatformData()
  const listing = listings.find((l) => l.id === order.listingId)
  const problem = acceptProblem(order, listing)

  if (side === null) {
    return <Note>You’re seeing this order as AgriFlow staff. Only the buyer and seller can change it.</Note>
  }
  if (order.status === 'Completed') {
    return <Note tone="good">Handed over and paid. This order is complete.</Note>
  }
  if (order.status === 'Declined' || order.status === 'Cancelled') {
    return <Note>This order is closed. {side === 'buyer' && 'You can place a new one from the listing.'}</Note>
  }

  if (order.status === 'Placed') {
    return side === 'seller' ? (
      <SellerAnswer order={order} problem={problem} />
    ) : (
      <Card>
        <p className="text-sm text-ink-700">Waiting for {order.sellerName} to accept, counter or decline.</p>
        <CancelButton order={order} side={side} />
      </Card>
    )
  }

  if (order.status === 'Countered') {
    return side === 'buyer' ? (
      <Card>
        <p className="text-sm text-ink-700">Accept the counter-offer, or cancel the order.</p>
        {problem && <p className="mt-2 text-sm text-status-risk-text">{problem}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={!!problem} onClick={() => updateOrder(acceptOrder(order, now()))}>
            Accept the counter-offer
          </Button>
        </div>
        <CancelButton order={order} side={side} />
      </Card>
    ) : (
      <Note>Waiting for {order.buyerName} to answer your counter-offer.</Note>
    )
  }

  // Accepted: the seller marks the handover and the payment, in either order.
  return side === 'seller' ? (
    <Card>
      <h2 className="font-display text-sm font-semibold text-ink-900">To finish</h2>
      <ul className="mt-3 flex flex-col gap-3">
        <Check done={order.handedOver} label={order.handover === 'collect' ? 'Collected by the buyer' : 'Delivered'}>
          <Button size="sm" variant="outline" onClick={() => updateOrder(markHandedOver(order, now()))}>
            Mark handed over
          </Button>
        </Check>
        <Check done={!!order.paid} label={`Payment of ${describeTotal(order)} received`}>
          <PaymentButton onPaid={(method) => updateOrder(markPaid(order, method, now()))} />
        </Check>
      </ul>
      {!order.handedOver && <CancelButton order={order} side={side} label="I can’t fulfil it" />}
    </Card>
  ) : (
    <Card>
      <p className="text-sm text-ink-700">
        Accepted.{' '}
        {order.handover === 'collect' ? `Collect it from ${order.sellerName}` : `${order.sellerName} will deliver it`}
        {order.handoverOn ? ` on ${formatDate(order.handoverOn)}` : ''}, and pay {describeTotal(order)} in cash or by
        mobile money. AgriFlow doesn’t take payments yet.
      </p>
      {!order.handedOver && <CancelButton order={order} side={side} />}
    </Card>
  )
}

function SellerAnswer({ order, problem }: { order: MarketOrder; problem: string | null }) {
  const { updateOrder } = usePlatformData()
  const [mode, setMode] = useState<'none' | 'counter' | 'decline'>('none')
  const [quantity, setQuantity] = useState(String(order.quantity))
  const [price, setPrice] = useState(String(order.pricePerUnit))
  const [note, setNote] = useState('')
  const per = UNITS.find((u) => u.value === order.unit)!.one

  function counter(e: FormEvent) {
    e.preventDefault()
    updateOrder(counterOrder(order, { quantity: Number(quantity), pricePerUnit: Number(price) }, now(), note))
  }

  return (
    <Card>
      <p className="text-sm text-ink-700">
        {order.buyerName} would like {describeTerms(order, order)}. Accept it, offer different terms, or decline.
      </p>
      {problem && <p className="mt-2 text-sm text-status-risk-text">{problem}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={!!problem} onClick={() => updateOrder(acceptOrder(order, now()))}>
          Accept
        </Button>
        <Button size="sm" variant="outline" aria-expanded={mode === 'counter'} onClick={() => setMode('counter')}>
          Counter-offer
        </Button>
        <Button size="sm" variant="ghost" aria-expanded={mode === 'decline'} onClick={() => setMode('decline')}>
          Decline
        </Button>
      </div>

      {mode === 'counter' && (
        <form onSubmit={counter} className="mt-4 flex flex-col gap-3 border-t border-ink-100 pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={`Quantity (${order.forHire ? 'pieces' : UNITS.find((u) => u.value === order.unit)!.label.toLowerCase()})`}
            >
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
            <Field label={`Price per ${per} (${order.currency})`}>
              <input
                type="number"
                inputMode="numeric"
                required
                min="1"
                step="any"
                className={inputClass}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Message (optional)">
            <textarea
              className={inputClass}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <p className="text-sm text-ink-700">
            New total:{' '}
            <span className="font-semibold">
              {formatMoneyFull(Math.round(Number(quantity) * Number(price) * (order.days ?? 1)) || 0, order.currency)}
            </span>
          </p>
          <div className="flex gap-2">
            <Button type="submit" size="sm">
              Send counter-offer
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode('none')}>
              Back
            </Button>
          </div>
        </form>
      )}

      {mode === 'decline' && (
        <div className="mt-4 flex flex-col gap-3 border-t border-ink-100 pt-4">
          <Field label="Why? (optional, the buyer sees this)">
            <textarea
              className={inputClass}
              rows={2}
              maxLength={500}
              placeholder="Sold out, or too far to deliver…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => updateOrder(declineOrder(order, now(), note))}>
              Decline the order
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode('none')}>
              Back
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function CancelButton({
  order,
  side,
  label = 'Cancel the order',
}: {
  order: MarketOrder
  side: OrderSide
  label?: string
}) {
  const { updateOrder } = usePlatformData()
  const [confirming, setConfirming] = useState(false)
  const [reason, setReason] = useState('')
  if (!confirming) {
    return (
      <Button size="sm" variant="ghost" className="mt-3" onClick={() => setConfirming(true)}>
        {label}
      </Button>
    )
  }
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl bg-status-risk-bg p-3" role="alert">
      <Field label="Cancel this order? Say why (optional, the other side sees this)">
        <textarea
          className={inputClass}
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => updateOrder(cancelOrder(order, side, now(), reason))}>
          Cancel it
        </Button>
        <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
      </div>
    </div>
  )
}

function PaymentButton({ onPaid }: { onPaid: (method: OrderPayment) => void }) {
  const [method, setMethod] = useState<OrderPayment>('mobile-money')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="How it was paid"
        className={`${inputClass} w-auto`}
        value={method}
        onChange={(e) => setMethod(e.target.value as OrderPayment)}
      >
        {PAYMENT_METHODS.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
      <Button size="sm" variant="outline" onClick={() => onPaid(method)}>
        Payment received
      </Button>
    </div>
  )
}

function Check({ done, label, children }: { done: boolean; label: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className={`flex items-center gap-2 text-sm ${done ? 'text-status-good-text' : 'text-ink-700'}`}>
        {done ? (
          <CheckCircle2 className="h-4 w-4" aria-hidden />
        ) : (
          <Circle className="h-4 w-4 text-ink-400" aria-hidden />
        )}
        {label}
        <span className="sr-only">{done ? ': done' : ': not yet'}</span>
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

function Timeline({ order, side }: { order: MarketOrder; side: OrderSide | null }) {
  const { updateOrder } = usePlatformData()
  const [text, setText] = useState('')

  function send(e: FormEvent) {
    e.preventDefault()
    if (!side || !text.trim()) return
    updateOrder(sendOrderMessage(order, side, text, now()))
    setText('')
  }

  return (
    <Card className="flex h-fit flex-col gap-4">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink-900">
        <MessageSquare className="h-4 w-4" aria-hidden />
        Timeline and messages
      </h2>
      <ol className="flex flex-col gap-3">
        {order.events.map((e) => (
          <TimelineItem key={e.id} event={e} mine={e.by === side} />
        ))}
      </ol>
      {side && (
        <form onSubmit={send} className="flex flex-col gap-2 border-t border-ink-100 pt-4">
          <Field label={`Message ${side === 'buyer' ? order.sellerName : order.buyerName}`}>
            <textarea
              className={inputClass}
              rows={2}
              maxLength={500}
              placeholder="When you’ll collect, where to meet…"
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

function TimelineItem({ event, mine }: { event: OrderEvent; mine: boolean }) {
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

import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { ChoiceField } from '@/components/choice-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import type { Order, OrderAction, OrderEvent, OrderPayment } from '@/market/types'
import { radius, space, usePalette } from '@/theme'

import { TransportCard } from '../deliveries/transport-card'
import { messageFor } from '../harvests/parts'
import { dateText, termsText, unitName } from '../marketplace/format'
import { Card, Row, StatusBadge } from './parts'

type Act = (action: OrderAction, details?: Parameters<typeof api.orderAction>[2]) => Promise<boolean>

/** One order, as on the web (/orders/:id): its terms, the next step, and the timeline. */
export function OrderDetail({ id }: { id: number }) {
  const { t } = useI18n()
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .getOrder(id)
      .then(setOrder)
      .catch((err) => setError(messageFor(err, t, t('orders.missing'))))
  }, [id, t])

  const act: Act = useCallback(
    async (action, details) => {
      setBusy(true)
      setError(null)
      try {
        setOrder(await api.orderAction(id, action, details))
        return true
      } catch (err) {
        setError(messageFor(err, t, t('common.failed')))
        return false
      } finally {
        setBusy(false)
      }
    },
    [id, t],
  )

  const back = () => (router.canGoBack() ? router.back() : router.replace('/orders'))
  return (
    <Screen wide header={<BackLink label={t('orders.title')} onPress={back} />}>
      {!order && !error ? <Text color="muted">{t('common.loading')}</Text> : null}
      {order ? (
        <View style={styles.columns}>
          <View style={styles.main}>
            <View style={styles.badges}>
              <StatusBadge status={order.status} />
              <Text variant="caption" color="muted">
                {t('orders.number', { id: order.id })}
              </Text>
            </View>
            <Text variant="heading">{order.listing_title}</Text>
            {order.listing ? (
              <Button
                variant="secondary"
                label={t('orders.seeListing')}
                onPress={() => router.push(`/marketplace/${order.listing}`)}
              />
            ) : null}
            <Summary order={order} />
            {order.status === 'countered' && order.counter ? (
              <Card>
                <Text variant="caption" color="muted">
                  {t('orders.counter.title', { seller: order.seller_name })}
                </Text>
                <Text variant="small">{termsText(order, order.counter, t)}</Text>
                <Text variant="label">{formatMoney(order.counter.total, order.currency)}</Text>
              </Card>
            ) : null}
            {error ? <Message tone="risk">{error}</Message> : null}
            <Actions order={order} act={act} busy={busy} />
            {order.handover === 'deliver' &&
            order.side &&
            (order.status === 'accepted' || order.status === 'completed') ? (
              <TransportCard
                order={order.id}
                canAsk={order.status === 'accepted' && !order.handed_over}
                currency={order.currency}
              />
            ) : null}
          </View>
          <View style={styles.side}>
            <Timeline order={order} act={act} busy={busy} />
          </View>
        </View>
      ) : error ? (
        <Message tone="risk">{error}</Message>
      ) : null}
    </Screen>
  )
}

function Summary({ order }: { order: Order }) {
  const { t } = useI18n()
  const open = order.status === 'placed' || order.status === 'countered'
  const handover = t(`orders.handover.${order.handover}`)
  return (
    <Card>
      <Row label={t('orders.row.seller')} value={order.seller_name} />
      <Row label={t('orders.row.buyer')} value={order.buyer_name} />
      <Row label={t(open ? 'orders.row.asked' : 'orders.row.agreed')} value={termsText(order, order, t)} />
      <Row label={t('orders.row.total')} value={formatMoney(order.total, order.currency)} />
      <Row
        label={t('orders.row.handover')}
        value={order.handover_on ? t('orders.handover.on', { handover, date: dateText(order.handover_on) }) : handover}
      />
      <Row
        label={t('orders.row.payment')}
        value={
          order.paid
            ? t('orders.payment.received', {
                method: t(`orders.method.${order.paid.method}`).toLowerCase(),
                date: dateText(order.paid.on),
              })
            : t('orders.payment.pending')
        }
      />
    </Card>
  )
}

function Actions({ order, act, busy }: { order: Order; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const { side, status } = order

  if (side === null) return <Message>{t('orders.staff')}</Message>
  if (status === 'completed') return <Message tone="good">{t('orders.done')}</Message>
  if (status === 'declined' || status === 'cancelled') {
    return <Message>{t(side === 'buyer' ? 'orders.closedBuyer' : 'orders.closed')}</Message>
  }

  if (status === 'placed') {
    return side === 'seller' ? (
      <SellerAnswer order={order} act={act} busy={busy} />
    ) : (
      <Card>
        <Text variant="small">{t('orders.waitSeller', { seller: order.seller_name })}</Text>
        <Cancel act={act} busy={busy} />
      </Card>
    )
  }

  if (status === 'countered') {
    return side === 'buyer' ? (
      <Card>
        <Text variant="small">{t('orders.answerCounter')}</Text>
        <Button label={t('orders.acceptCounter')} busy={busy} onPress={() => act('accept')} />
        <Cancel act={act} busy={busy} />
      </Card>
    ) : (
      <Message>{t('orders.waitBuyer', { buyer: order.buyer_name })}</Message>
    )
  }

  // Accepted: the seller marks the handover and the payment, in either order.
  const total = formatMoney(order.total, order.currency)
  if (side === 'seller') {
    return (
      <Card>
        <Text variant="label">{t('orders.finish')}</Text>
        <Step
          done={order.handed_over}
          label={t(order.handover === 'collect' ? 'orders.collected' : 'orders.delivered')}
        >
          <Button
            variant="secondary"
            disabled={busy}
            label={t('orders.markHandedOver')}
            onPress={() => act('hand-over')}
          />
        </Step>
        <Step done={!!order.paid} label={t('orders.paymentOf', { total })}>
          <Payment busy={busy} onPaid={(method) => act('paid', { method })} />
        </Step>
        {!order.handed_over ? <Cancel act={act} busy={busy} label={t('orders.cantFulfil')} /> : null}
      </Card>
    )
  }
  const when = order.handover_on ? t('orders.when', { date: dateText(order.handover_on) }) : ''
  return (
    <Card>
      <Text variant="small">
        {t(order.handover === 'collect' ? 'orders.acceptedCollect' : 'orders.acceptedDeliver', {
          seller: order.seller_name,
          when,
          total,
        })}
      </Text>
      {!order.handed_over ? <Cancel act={act} busy={busy} /> : null}
    </Card>
  )
}

function SellerAnswer({ order, act, busy }: { order: Order; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const [mode, setMode] = useState<'none' | 'counter' | 'decline'>('none')
  const [quantity, setQuantity] = useState(String(Number(order.quantity)))
  const [price, setPrice] = useState(String(Number(order.price_per_unit)))
  const [note, setNote] = useState('')
  const unit = order.for_hire ? 'piece' : order.unit
  const newTotal = Number(quantity.replace(',', '.')) * Number(price.replace(',', '.')) * (order.days ?? 1)

  return (
    <Card>
      <Text variant="small">{t('orders.ask', { buyer: order.buyer_name, terms: termsText(order, order, t) })}</Text>
      <Button label={t('orders.accept')} busy={busy} onPress={() => act('accept')} />
      <Button variant="secondary" label={t('orders.counter')} onPress={() => setMode('counter')} />
      <Button variant="secondary" label={t('orders.decline')} onPress={() => setMode('decline')} />

      {mode === 'counter' ? (
        <View style={styles.panel}>
          <TextField
            label={t('orders.counterQuantity', { unit: unitName(unit, false, t) })}
            keyboardType="decimal-pad"
            value={quantity}
            onChangeText={setQuantity}
          />
          <TextField
            label={t('orders.counterPrice', { unit: unitName(order.unit, true, t), currency: order.currency })}
            keyboardType="decimal-pad"
            value={price}
            onChangeText={setPrice}
          />
          <TextField label={t('orders.note')} value={note} onChangeText={setNote} multiline maxLength={500} />
          <Text variant="small">
            {t('orders.newTotal', { total: formatMoney(Number.isFinite(newTotal) ? newTotal : 0, order.currency) })}
          </Text>
          <Button
            label={t('orders.sendCounter')}
            busy={busy}
            onPress={() =>
              act('counter', {
                quantity: quantity.replace(',', '.'),
                price_per_unit: price.replace(',', '.'),
                text: note,
              })
            }
          />
          <Button variant="secondary" label={t('common.back')} onPress={() => setMode('none')} />
        </View>
      ) : null}

      {mode === 'decline' ? (
        <View style={styles.panel}>
          <TextField
            label={t('orders.declineWhy')}
            placeholder={t('orders.declinePlaceholder')}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={500}
          />
          <Button label={t('orders.declineYes')} busy={busy} onPress={() => act('decline', { text: note })} />
          <Button variant="secondary" label={t('common.back')} onPress={() => setMode('none')} />
        </View>
      ) : null}
    </Card>
  )
}

function Cancel({ act, busy, label }: { act: Act; busy: boolean; label?: string }) {
  const { t } = useI18n()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  if (!asking) return <Button variant="secondary" label={label ?? t('orders.cancel')} onPress={() => setAsking(true)} />
  return (
    <View style={styles.panel}>
      <TextField label={t('orders.cancelWhy')} value={reason} onChangeText={setReason} multiline maxLength={500} />
      <Button label={t('orders.cancelYes')} busy={busy} onPress={() => act('cancel', { text: reason })} />
      <Button variant="secondary" label={t('orders.cancelNo')} onPress={() => setAsking(false)} />
    </View>
  )
}

function Payment({ busy, onPaid }: { busy: boolean; onPaid: (method: OrderPayment) => void }) {
  const { t } = useI18n()
  const [method, setMethod] = useState<OrderPayment>('mobile-money')
  return (
    <>
      <ChoiceField
        label={t('orders.howPaid')}
        choices={(['mobile-money', 'cash'] as OrderPayment[]).map((m) => ({
          value: m,
          label: t(`orders.method.${m}`),
        }))}
        value={method}
        onChange={(m) => setMethod(m as OrderPayment)}
      />
      <Button variant="secondary" disabled={busy} label={t('orders.markPaid')} onPress={() => onPaid(method)} />
    </>
  )
}

function Step({ done, label, children }: { done: boolean; label: string; children: React.ReactNode }) {
  const { t } = useI18n()
  const palette = usePalette()
  return (
    <View style={styles.step}>
      <View aria-label={t(done ? 'orders.stepDone' : 'orders.stepToDo', { step: label })} style={styles.stepLabel}>
        <View
          aria-hidden
          style={[
            styles.dot,
            { borderColor: done ? palette.good : palette.muted },
            done && { backgroundColor: palette.good },
          ]}
        />
        <Text variant="small" style={done ? { color: palette.good } : undefined}>
          {label}
        </Text>
      </View>
      {done ? null : children}
    </View>
  )
}

function Timeline({ order, act, busy }: { order: Order; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const other = order.side === 'buyer' ? order.seller_name : order.buyer_name
  return (
    <Card>
      <Text variant="label">{t('orders.timeline')}</Text>
      {order.events.map((e) => (
        <Event key={e.id} event={e} mine={e.by === order.side} />
      ))}
      {order.side ? (
        <View style={styles.panel}>
          <TextField
            label={t('orders.messageTo', { name: other })}
            placeholder={t('orders.messagePlaceholder')}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={500}
          />
          <Button
            variant="secondary"
            label={t('orders.send')}
            busy={busy}
            disabled={!text.trim()}
            onPress={async () => {
              if (await act('message', { text })) setText('')
            }}
          />
        </View>
      ) : null}
    </Card>
  )
}

function Event({ event, mine }: { event: OrderEvent; mine: boolean }) {
  const { t } = useI18n()
  const palette = usePalette()
  const name = mine ? t('orders.you') : event.name
  const when = `${dateText(event.created_at)}, ${new Date(event.created_at).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  })}`
  if (event.kind === 'message') {
    return (
      <View style={[styles.message, mine ? styles.mine : styles.theirs]}>
        <View
          style={[
            styles.bubble,
            { backgroundColor: mine ? palette.canvas : palette.surface, borderColor: palette.border },
          ]}
        >
          <Text variant="small">{event.text}</Text>
        </View>
        <Text variant="caption" color="muted">{`${name} · ${when}`}</Text>
      </View>
    )
  }
  return (
    <View style={[styles.event, { borderLeftColor: palette.border }]}>
      <Text variant="small">{t(`orders.event.${event.kind}`, { name })}</Text>
      {event.text ? <Text variant="small" color="muted">{`“${event.text}”`}</Text> : null}
      <Text variant="caption" color="muted">
        {when}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  // Side by side on wide screens, stacked on phones.
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  main: { flexGrow: 3, flexBasis: 320, gap: space.md },
  side: { flexGrow: 2, flexBasis: 300, gap: space.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  panel: { gap: space.sm, paddingTop: space.sm },
  step: { gap: space.sm },
  stepLabel: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  event: { borderLeftWidth: 2, paddingLeft: space.sm, gap: 2 },
  message: { gap: 2, maxWidth: '85%' },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
  bubble: { borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm },
})

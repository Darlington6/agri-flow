import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/checkbox'
import { ChoiceField } from '@/components/choice-field'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import type {
  Contract,
  ContractAction,
  ContractDelivery,
  ContractEvent,
  ContractPayment,
  ContractSide,
} from '@/contracts/types'
import { useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import { radius, space, usePalette } from '@/theme'

import { CallButton } from '../deliveries/parts'
import { TransportCard } from '../deliveries/transport-card'
import { messageFor } from '../harvests/parts'
import { dateText, quantityText, unitName } from '../marketplace/format'
import { Card, Row } from '../orders/parts'
import { ContractBadge, cropText, otherName, posterOf, termsOf, valueText } from './parts'

type Act = (action: ContractAction, details?: Record<string, unknown>) => Promise<boolean>
const number = (s: string) => s.trim().replace(',', '.')
/** Today on the phone's calendar, as YYYY-MM-DD. */
function today() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * One contract, as on the web (/contracts/:id): the terms both sides sign,
 * the next step, deliveries and their payments, the cooperative's member
 * shares, transport, and the timeline.
 */
export function ContractDetail({ id }: { id: number }) {
  const { t } = useI18n()
  const [contract, setContract] = useState<Contract | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .getContract(id)
      .then(setContract)
      .catch((err) => setError(messageFor(err, t, t('contracts.missing'))))
  }, [id, t])

  const act: Act = useCallback(
    async (action, details) => {
      setBusy(true)
      setError(null)
      try {
        const changed = await api.contractAction(id, action, details)
        // The members list comes only on GET; keep it.
        setContract((now) => ({ ...changed, members: now?.members }))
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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/contracts'))
  return (
    <Screen wide header={<BackLink label={t('contracts.title')} onPress={back} />}>
      {!contract && !error ? <Text color="muted">{t('common.loading')}</Text> : null}
      {contract ? (
        <View style={styles.columns}>
          <View style={styles.main}>
            <View style={styles.badges}>
              <ContractBadge status={contract.status} />
              <Text variant="caption" color="muted">
                {t('contracts.number', { id: contract.id })}
              </Text>
            </View>
            <Text variant="heading">{cropText(contract, t)}</Text>
            <Terms contract={contract} />
            {contract.phone && (contract.side === 'buyer' || contract.side === 'supplier') ? (
              <CallButton name={otherName(contract)} phone={contract.phone} />
            ) : null}
            {error ? <Message tone="risk">{error}</Message> : null}
            <Actions contract={contract} act={act} busy={busy} />
            {contract.supplier_kind === 'cooperative' &&
            (contract.status === 'signing' || contract.status === 'active') &&
            contract.side === 'supplier' ? (
              <Shares contract={contract} act={act} busy={busy} />
            ) : null}
            {contract.deliveries.length ? <Deliveries contract={contract} act={act} busy={busy} /> : null}
            {(contract.side === 'buyer' || contract.side === 'supplier') &&
            (contract.status === 'active' || contract.status === 'completed') ? (
              <TransportCard
                contract={contract.id}
                canAsk={contract.status === 'active'}
                currency={contract.currency}
              />
            ) : null}
          </View>
          <View style={styles.side}>
            <Timeline contract={contract} act={act} busy={busy} />
          </View>
        </View>
      ) : error ? (
        <Message tone="risk">{error}</Message>
      ) : null}
    </Screen>
  )
}

function Terms({ contract }: { contract: Contract }) {
  const { t } = useI18n()
  const signed = (at: string | null) =>
    at ? t('contracts.signedOn', { date: dateText(at) }) : t('contracts.notSigned')
  const agreed = contract.status === 'active' || contract.status === 'completed'
  return (
    <Card>
      <Row label={t('contracts.row.buyer')} value={contract.buyer_name} />
      <Row label={t('contracts.row.supplier')} value={contract.supplier_name} />
      <Row label={t('contracts.row.terms')} value={termsOf(contract, t)} />
      <Row label={t('contracts.row.value')} value={valueText(contract)} />
      <Row label={t('contracts.row.by')} value={dateText(contract.deliver_by)} />
      <Row
        label={t('contracts.row.deliverTo')}
        value={[contract.delivery_place, contract.delivery_region].filter(Boolean).join(', ')}
      />
      <Row label={t('contracts.row.buyerSigned')} value={signed(contract.buyer_signed_at)} />
      <Row label={t('contracts.row.supplierSigned')} value={signed(contract.supplier_signed_at)} />
      {agreed ? (
        <Row
          label={t('contracts.row.progress')}
          value={t('contracts.progress', {
            delivered: quantityText(contract.delivered, contract.unit, t),
            received: quantityText(contract.received, contract.unit, t),
            total: quantityText(contract.quantity, contract.unit, t),
          })}
        />
      ) : null}
    </Card>
  )
}

function Agree({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  const { t } = useI18n()
  const [agree, setAgree] = useState(false)
  return (
    <>
      <Checkbox checked={agree} onChange={setAgree} label={t('contracts.agree')}>
        <Text variant="small">{t('contracts.agree')}</Text>
      </Checkbox>
      <Button label={label} busy={busy} disabled={!agree} onPress={onPress} />
    </>
  )
}

function Actions({ contract, act, busy }: { contract: Contract; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const { side, status } = contract
  const other = side === 'buyer' || side === 'supplier' ? otherName(contract) : ''

  if (side === null) return <Message>{t('contracts.staff')}</Message>
  if (side === 'member') {
    const share = contract.shares[0]
    return (
      <Message>
        {share
          ? t('contracts.memberShare', {
              name: contract.supplier_name,
              amount: quantityText(share.quantity, contract.unit, t),
            })
          : t('contracts.memberNoShare', { name: contract.supplier_name })}
      </Message>
    )
  }
  if (status === 'completed') return <Message tone="good">{t('contracts.done')}</Message>
  if (status === 'declined' || status === 'withdrawn' || status === 'cancelled') {
    return <Message>{t(`contracts.ended.${status}`)}</Message>
  }

  const poster: ContractSide = posterOf(contract)
  if (status === 'offered') {
    if (side === poster) {
      return <Answer contract={contract} act={act} busy={busy} />
    }
    return (
      <Card>
        <Text variant="small">{t('contracts.waitAnswer', { name: other })}</Text>
        <Button variant="secondary" label={t('contracts.withdraw')} busy={busy} onPress={() => act('withdraw')} />
      </Card>
    )
  }

  if (status === 'signing') {
    if (side === contract.offered_by) {
      return (
        <Card>
          <Text variant="small">{t('contracts.signIntro', { name: other })}</Text>
          <Agree label={t('contracts.sign')} busy={busy} onPress={() => act('sign', { agree: true })} />
          <Button variant="secondary" label={t('contracts.withdraw')} busy={busy} onPress={() => act('withdraw')} />
        </Card>
      )
    }
    return <Message>{t('contracts.waitSign', { name: other })}</Message>
  }

  // Active: the supplier records deliveries; the buyer confirms and pays each.
  return (
    <Card>
      {side === 'supplier' ? (
        <DeliveryForm contract={contract} act={act} busy={busy} />
      ) : (
        <Text variant="small">{t('contracts.buyerActive', { name: other })}</Text>
      )}
      {contract.deliveries.length === 0 ? <Cancel act={act} busy={busy} /> : null}
    </Card>
  )
}

function Answer({ contract, act, busy }: { contract: Contract; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <Card>
      <Text variant="small">{t('contracts.answerIntro', { name: otherName(contract) })}</Text>
      <Agree label={t('contracts.acceptSign')} busy={busy} onPress={() => act('accept', { agree: true })} />
      {declining ? (
        <View style={styles.panel}>
          <TextField
            label={t('contracts.declineWhy')}
            optional
            value={reason}
            onChangeText={setReason}
            maxLength={500}
          />
          <Button label={t('contracts.declineYes')} busy={busy} onPress={() => act('decline', { text: reason })} />
          <Button variant="secondary" label={t('common.back')} onPress={() => setDeclining(false)} />
        </View>
      ) : (
        <Button variant="secondary" label={t('contracts.decline')} onPress={() => setDeclining(true)} />
      )}
    </Card>
  )
}

function DeliveryForm({ contract, act, busy }: { contract: Contract; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const left = Math.max(0, Math.round((Number(contract.quantity) - Number(contract.delivered)) * 100) / 100)
  const [open, setOpen] = useState(false)
  const [quantity, setQuantity] = useState(String(left))
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')

  if (left <= 0) return <Text variant="small">{t('contracts.allDelivered')}</Text>
  if (!open) {
    return (
      <>
        <Text variant="small">{t('contracts.leftToDeliver', { amount: quantityText(left, contract.unit, t) })}</Text>
        <Button label={t('contracts.recordDelivery')} onPress={() => setOpen(true)} />
      </>
    )
  }
  return (
    <View style={styles.panel}>
      <TextField
        label={t('contracts.deliveryQuantity', {
          unit: unitName(contract.unit, false, t),
          amount: quantityText(left, contract.unit, t),
        })}
        keyboardType="decimal-pad"
        value={quantity}
        onChangeText={setQuantity}
      />
      <DateField label={t('contracts.deliveredOn')} value={date} onChange={setDate} />
      <TextField label={t('contracts.deliveryNote')} optional value={note} onChangeText={setNote} maxLength={300} />
      <Button
        label={t('contracts.saveDelivery')}
        busy={busy}
        disabled={!date || !(Number(number(quantity)) > 0)}
        onPress={async () => {
          if (await act('deliver', { quantity: number(quantity), delivered_on: date, note: note.trim() })) {
            setOpen(false)
            setNote('')
          }
        }}
      />
      <Button variant="secondary" label={t('common.back')} onPress={() => setOpen(false)} />
    </View>
  )
}

function Cancel({ act, busy }: { act: Act; busy: boolean }) {
  const { t } = useI18n()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  if (!asking) return <Button variant="secondary" label={t('contracts.cancel')} onPress={() => setAsking(true)} />
  return (
    <View style={styles.panel}>
      <TextField label={t('contracts.cancelWhy')} value={reason} onChangeText={setReason} multiline maxLength={500} />
      <Button
        label={t('contracts.cancelYes')}
        busy={busy}
        disabled={!reason.trim()}
        onPress={() => act('cancel', { text: reason.trim() })}
      />
      <Button variant="secondary" label={t('orders.cancelNo')} onPress={() => setAsking(false)} />
    </View>
  )
}

function Deliveries({ contract, act, busy }: { contract: Contract; act: Act; busy: boolean }) {
  const { t } = useI18n()
  return (
    <Card>
      <Text variant="label">{t('contracts.deliveries')}</Text>
      {contract.deliveries.map((d) => (
        <DeliveryRow key={d.id} contract={contract} delivery={d} act={act} busy={busy} />
      ))}
    </Card>
  )
}

const METHODS: ContractPayment[] = ['mobile-money', 'bank', 'cash']

function DeliveryRow({
  contract,
  delivery: d,
  act,
  busy,
}: {
  contract: Contract
  delivery: ContractDelivery
  act: Act
  busy: boolean
}) {
  const { t } = useI18n()
  const palette = usePalette()
  const [method, setMethod] = useState<ContractPayment>('mobile-money')
  const active = contract.status === 'active'
  const buyer = contract.side === 'buyer' && active
  const supplier = contract.side === 'supplier' && active
  const facts = [
    d.received_at ? t('contracts.received') : t('contracts.notReceived'),
    d.paid_method
      ? t('contracts.paidBy', { method: t(`contracts.method.${d.paid_method}`).toLowerCase() })
      : t('contracts.notPaid'),
    d.payment_confirmed_at ? t('contracts.paymentConfirmed') : '',
  ].filter(Boolean)
  return (
    <View style={[styles.delivery, { borderTopColor: palette.border }]}>
      <Text variant="small">
        {`${quantityText(d.quantity, contract.unit, t)} · ${dateText(d.delivered_on)} · ${formatMoney(d.amount, contract.currency)}`}
      </Text>
      <Text variant="caption" color="muted">
        {facts.join(' · ')}
      </Text>
      {d.note ? <Text variant="caption" color="muted">{`“${d.note}”`}</Text> : null}
      {buyer && !d.received_at ? (
        <Button
          variant="secondary"
          label={t('contracts.confirmReceived')}
          disabled={busy}
          onPress={() => act('receive', { delivery: d.id })}
        />
      ) : null}
      {buyer && !d.paid_method ? (
        <>
          <ChoiceField
            label={t('orders.howPaid')}
            choices={METHODS.map((m) => ({ value: m, label: t(`contracts.method.${m}`) }))}
            value={method}
            onChange={(m) => setMethod(m as ContractPayment)}
          />
          <Button
            variant="secondary"
            label={t('contracts.markPaid')}
            disabled={busy}
            onPress={() => act('paid', { delivery: d.id, method })}
          />
        </>
      ) : null}
      {supplier && d.paid_method && !d.payment_confirmed_at ? (
        <Button
          variant="secondary"
          label={t('contracts.confirmPayment')}
          disabled={busy}
          onPress={() => act('confirm-payment', { delivery: d.id })}
        />
      ) : null}
    </View>
  )
}

/** The cooperative shares its contract among confirmed members (each member sees their own share above). */
function Shares({ contract, act, busy }: { contract: Contract; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const members = contract.members ?? []
  const [amounts, setAmounts] = useState<Record<number, string>>(() =>
    Object.fromEntries(contract.shares.map((s) => [s.farmer, String(Number(s.quantity))])),
  )
  const [editing, setEditing] = useState(false)
  const total = Object.values(amounts).reduce((sum, v) => sum + (Number(number(v)) || 0), 0)
  return (
    <Card>
      <Text variant="label">{t('contracts.shares')}</Text>
      {contract.shares.length === 0 ? (
        <Text variant="small" color="muted">
          {t('contracts.sharesNone')}
        </Text>
      ) : null}
      {!editing
        ? contract.shares.map((s) => (
            <Row key={s.farmer} label={s.farmer_name} value={quantityText(s.quantity, contract.unit, t)} />
          ))
        : null}
      {editing ? (
        <View style={styles.panel}>
          {members.length === 0 ? <Message>{t('contracts.sharesNoMembers')}</Message> : null}
          {members.map((m) => (
            <TextField
              key={m.farmer}
              label={`${m.name} (${unitName(contract.unit, false, t)})`}
              keyboardType="decimal-pad"
              value={amounts[m.farmer] ?? ''}
              onChangeText={(v) => setAmounts((a) => ({ ...a, [m.farmer]: v }))}
            />
          ))}
          <Text variant="small">
            {t('contracts.sharesTotal', {
              shared: quantityText(Math.round(total * 100) / 100, contract.unit, t),
              total: quantityText(contract.quantity, contract.unit, t),
            })}
          </Text>
          <Button
            label={t('contracts.sharesSave')}
            busy={busy}
            onPress={async () => {
              const shares = Object.entries(amounts)
                .filter(([, v]) => Number(number(v)) > 0)
                .map(([farmer, v]) => ({ farmer: Number(farmer), quantity: number(v) }))
              if (await act('shares', { shares })) setEditing(false)
            }}
          />
          <Button variant="secondary" label={t('common.back')} onPress={() => setEditing(false)} />
        </View>
      ) : (
        <Button variant="secondary" label={t('contracts.sharesEdit')} onPress={() => setEditing(true)} />
      )}
    </Card>
  )
}

function Timeline({ contract, act, busy }: { contract: Contract; act: Act; busy: boolean }) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const talking = contract.side === 'buyer' || contract.side === 'supplier'
  return (
    <Card>
      <Text variant="label">{t('orders.timeline')}</Text>
      {contract.events.map((e) => (
        <Event key={e.id} event={e} mine={e.by === contract.side} />
      ))}
      {talking ? (
        <View style={styles.panel}>
          <TextField
            label={t('orders.messageTo', { name: otherName(contract) })}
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

function Event({ event, mine }: { event: ContractEvent; mine: boolean }) {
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
      <Text variant="small">{t(`contracts.event.${event.kind}`, { name })}</Text>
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
  delivery: { borderTopWidth: 1, paddingTop: space.sm, gap: space.xs },
  event: { borderLeftWidth: 2, paddingLeft: space.sm, gap: 2 },
  message: { gap: 2, maxWidth: '85%' },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
  bubble: { borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm },
})

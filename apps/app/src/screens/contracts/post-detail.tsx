import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/checkbox'
import { ChipGroup } from '@/components/chip-group'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import type { Contract, Post, SupplierKind } from '@/contracts/types'
import { useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import { space } from '@/theme'

import { messageFor } from '../harvests/parts'
import { dateText, quantityText, unitName } from '../marketplace/format'
import { Card, Row } from '../orders/parts'
import { abilitiesOf, ContractBadge, cropText, leftOf, termsOf, valueText } from './parts'

const number = (s: string) => s.trim().replace(',', '.')

/**
 * One post to buy or to sell. Others offer on it; whoever posted sees the
 * offers, accepts one (that's their signature) or declines, and can close it.
 */
export function PostDetail({ id }: { id: number }) {
  const { t } = useI18n()
  const [post, setPost] = useState<Post | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [abilities, setAbilities] = useState<ReturnType<typeof abilitiesOf> | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      api
        .getPost(id)
        .then(setPost)
        .catch((err) => setError(messageFor(err, t, t('contracts.postMissing')))),
    [id, t],
  )

  useEffect(() => {
    load()
    api
      .getProfiles()
      .then((profiles) => setAbilities(abilitiesOf(profiles)))
      .catch(() => setAbilities({ canBuy: false, supplierKinds: [] }))
  }, [load])

  async function answer(contract: Contract, action: 'accept' | 'decline', text = '') {
    setBusy(true)
    setError(null)
    try {
      await api.contractAction(contract.id, action, action === 'accept' ? { agree: true } : { text })
      if (action === 'accept') router.push(`/contracts/${contract.id}`)
      else await load()
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  async function close() {
    setBusy(true)
    setError(null)
    try {
      setPost({ ...(await api.closePost(id)), contracts: post?.contracts })
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/contracts'))
  if (!post) {
    return (
      <Screen header={<BackLink label={t('contracts.title')} onPress={back} />}>
        {error ? <Message tone="risk">{error}</Message> : <Text color="muted">{t('common.loading')}</Text>}
      </Screen>
    )
  }

  const left = leftOf(post)
  const offers = (post.contracts ?? []).filter((c) => c.status === 'offered')
  const others = (post.contracts ?? []).filter((c) => c.status !== 'offered')
  const canOffer =
    abilities && (post.side === 'buy' ? abilities.supplierKinds.length > 0 : abilities.canBuy) && post.status === 'open'

  return (
    <Screen wide header={<BackLink label={t('contracts.title')} onPress={back} />}>
      <View style={styles.columns}>
        <View style={styles.main}>
          <Text variant="caption" color={post.side === 'buy' ? 'info' : 'good'}>
            {t(`contracts.side.${post.side}`)}
            {post.status === 'closed' ? ` · ${t('contracts.closed')}` : ''}
          </Text>
          <Text variant="heading">{cropText(post, t)}</Text>
          <Card>
            <Row
              label={t(post.side === 'buy' ? 'contracts.row.buyer' : 'contracts.row.seller')}
              value={post.owner_name}
            />
            <Row label={t('contracts.row.wants')} value={termsOf(post, t)} />
            <Row label={t('contracts.row.left')} value={quantityText(left, post.unit, t)} />
            <Row label={t('contracts.row.by')} value={dateText(post.deliver_by)} />
            <Row
              label={t(post.side === 'buy' ? 'contracts.row.deliverTo' : 'contracts.row.where')}
              value={[post.place, post.region].filter(Boolean).join(', ')}
            />
            {post.note ? <Row label={t('contracts.row.note')} value={post.note} /> : null}
          </Card>
          {error ? <Message tone="risk">{error}</Message> : null}

          {post.is_mine ? (
            post.status === 'open' ? (
              <Button variant="secondary" label={t('contracts.closePost')} busy={busy} onPress={close} />
            ) : (
              <Message>{t('contracts.closedNote')}</Message>
            )
          ) : post.my_contract ? (
            <Card>
              <Text variant="small">{t('contracts.haveOffer')}</Text>
              <Button label={t('contracts.seeOffer')} onPress={() => router.push(`/contracts/${post.my_contract}`)} />
            </Card>
          ) : canOffer && left > 0 ? (
            <OfferForm post={post} left={left} kinds={abilities.supplierKinds} />
          ) : abilities && post.status === 'open' && left > 0 ? (
            <Message>{t(post.side === 'buy' ? 'contracts.onlySuppliers' : 'contracts.onlyBuyers')}</Message>
          ) : null}
        </View>

        {post.is_mine ? (
          <View style={styles.side}>
            <Text variant="heading">{t('contracts.offers')}</Text>
            {offers.length === 0 ? <Text color="muted">{t('contracts.noOffers')}</Text> : null}
            {offers.map((c) => (
              <OfferCard key={c.id} contract={c} post={post} busy={busy} onAnswer={answer} />
            ))}
            {others.length ? <Text variant="label">{t('contracts.fromThisPost')}</Text> : null}
            {others.map((c) => (
              <Card key={c.id}>
                <View style={styles.badges}>
                  <ContractBadge status={c.status} />
                  <Text variant="small">{post.side === 'buy' ? c.supplier_name : c.buyer_name}</Text>
                </View>
                <Text variant="small">{`${termsOf(c, t)} · ${valueText(c)}`}</Text>
                <Button
                  variant="secondary"
                  label={t('contracts.open')}
                  onPress={() => router.push(`/contracts/${c.id}`)}
                />
              </Card>
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  )
}

function OfferCard({
  contract,
  post,
  busy,
  onAnswer,
}: {
  contract: Contract
  post: Post
  busy: boolean
  onAnswer: (contract: Contract, action: 'accept' | 'decline', text?: string) => void
}) {
  const { t } = useI18n()
  const [agree, setAgree] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const who = post.side === 'buy' ? contract.supplier_name : contract.buyer_name
  const note = contract.events.find((e) => e.kind === 'offered')?.text
  return (
    <Card>
      <Text variant="label">{who}</Text>
      <Text variant="small">{`${termsOf(contract, t)} · ${valueText(contract)}`}</Text>
      <Text variant="small" color="muted">
        {`${t('contracts.by', { date: dateText(contract.deliver_by) })} · ${contract.delivery_place}`}
      </Text>
      {note ? <Text variant="small" color="muted">{`“${note}”`}</Text> : null}
      <Checkbox checked={agree} onChange={setAgree} label={t('contracts.agree')}>
        <Text variant="small">{t('contracts.agree')}</Text>
      </Checkbox>
      <Button
        label={t('contracts.acceptSign')}
        busy={busy}
        disabled={!agree}
        onPress={() => onAnswer(contract, 'accept')}
      />
      {declining ? (
        <View style={styles.panel}>
          <TextField
            label={t('contracts.declineWhy')}
            optional
            value={reason}
            onChangeText={setReason}
            maxLength={500}
          />
          <Button label={t('contracts.declineYes')} busy={busy} onPress={() => onAnswer(contract, 'decline', reason)} />
          <Button variant="secondary" label={t('common.back')} onPress={() => setDeclining(false)} />
        </View>
      ) : (
        <Button variant="secondary" label={t('contracts.decline')} onPress={() => setDeclining(true)} />
      )}
    </Card>
  )
}

function OfferForm({ post, left, kinds }: { post: Post; left: number; kinds: SupplierKind[] }) {
  const { t } = useI18n()
  const [kind, setKind] = useState<SupplierKind>(kinds[0] ?? 'farmer')
  const [quantity, setQuantity] = useState(String(left))
  const [price, setPrice] = useState(String(Number(post.price_per_unit)))
  const [date, setDate] = useState(post.deliver_by)
  const [place, setPlace] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const total = Number(number(quantity)) * Number(number(price))
  const selling = post.side === 'buy'

  async function send() {
    if (!(Number(number(quantity)) > 0) || Number(number(quantity)) > left) {
      setError(t('contracts.offer.quantityRange', { amount: quantityText(left, post.unit, t) }))
      return
    }
    if (!selling && !place.trim()) {
      setError(t('contracts.form.placeMissing'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const contract = await api.makeOffer({
        post: post.id,
        quantity: number(quantity),
        price_per_unit: number(price),
        ...(date ? { deliver_by: date } : {}),
        ...(selling ? { supplier_kind: kind } : { delivery_place: place.trim() }),
        note: note.trim(),
      })
      router.replace(`/contracts/${contract.id}`)
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <Text variant="label">{t(selling ? 'contracts.offer.titleSupply' : 'contracts.offer.titleBuy')}</Text>
      <Text variant="small" color="muted">
        {t('contracts.offer.intro', { name: post.owner_name })}
      </Text>
      {selling && kinds.length > 1 ? (
        <ChipGroup
          single
          legend={t('contracts.form.as')}
          options={kinds.map((k) => ({ value: k, label: t(`contracts.kind.${k}`) }))}
          value={[kind]}
          onChange={(v) => v[0] && setKind(v[0] as SupplierKind)}
        />
      ) : null}
      <TextField
        label={t('contracts.offer.quantity', {
          unit: unitName(post.unit, false, t),
          amount: quantityText(left, post.unit, t),
        })}
        keyboardType="decimal-pad"
        value={quantity}
        onChangeText={setQuantity}
      />
      <TextField
        label={t('contracts.form.price', { unit: unitName(post.unit, true, t) })}
        hint={t('contracts.offer.priceHint')}
        keyboardType="decimal-pad"
        value={price}
        onChangeText={setPrice}
      />
      <DateField label={t('contracts.form.date.buy')} value={date} onChange={setDate} future />
      {!selling ? (
        <TextField
          label={t('contracts.form.place.buy')}
          hint={t('contracts.form.placeHint.buy')}
          value={place}
          onChangeText={setPlace}
          maxLength={150}
        />
      ) : null}
      <TextField
        label={t('contracts.form.note')}
        optional
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
      />
      {Number.isFinite(total) && total > 0 ? (
        <Text variant="small">{t('orders.form.total', { total: formatMoney(total, post.currency) })}</Text>
      ) : null}
      <Text variant="caption" color="muted">
        {t('contracts.offer.next', { name: post.owner_name })}
      </Text>
      {error ? <Message tone="risk">{error}</Message> : null}
      <Button label={t('contracts.offer.send')} busy={busy} onPress={send} />
    </Card>
  )
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  main: { flexGrow: 3, flexBasis: 320, gap: space.md },
  side: { flexGrow: 2, flexBasis: 300, gap: space.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  panel: { gap: space.sm, paddingTop: space.sm },
})
